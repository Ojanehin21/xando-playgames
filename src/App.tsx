import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeftRight,
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameBoard, CellValue, Mark } from './components/GameBoard';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { SaveConfirmModal } from './components/SaveConfirmModal';
import { ShareQrModal } from './components/ShareQrModal';
import { StandaloneHtmlModal } from './components/StandaloneHtmlModal';
import { getAccessToken, googleSignIn, initAuth, logout } from './lib/googleAuth';
import {
  appendMatchRow,
  createMatchSpreadsheet,
  extractSpreadsheetId,
  getSpreadsheetMetadata,
  MatchRecord,
  readSheetRows,
  SpreadsheetMetadata,
} from './lib/sheetsApi';
import { playDrawSound, playMoveSound, playWinSound } from './lib/sound';

const WINNING_LINES: number[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

type RoundState = 'PLAYING' | 'ROUND_OVER';

function evaluateBoard(board: CellValue[]): {
  winner: Mark | 'DRAW' | null;
  line: number[] | null;
} {
  for (const line of WINNING_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'DRAW', line: null };
  }
  return { winner: null, line: null };
}

function formatBoardSnapshot(board: CellValue[]): string {
  return [0, 3, 6]
    .map((start) =>
      board
        .slice(start, start + 3)
        .map((c) => c ?? '-')
        .join('')
    )
    .join(' / ');
}

function formatTimestamp(date: Date): string {
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function App() {
  // Player configuration
  const [player1Name, setPlayer1Name] = useState('Alex');
  const [player2Name, setPlayer2Name] = useState('Jordan');
  const [player1Mark, setPlayer1Mark] = useState<Mark>('X');

  // Game state machine
  const [board, setBoard] = useState<CellValue[]>(Array(9).fill(null));
  const [currentTurn, setCurrentTurn] = useState<Mark>('X');
  const [roundState, setRoundState] = useState<RoundState>('PLAYING');
  const [winningLine, setWinningLine] = useState<number[] | null>(null);
  const [roundWinner, setRoundWinner] = useState<Mark | 'DRAW' | null>(null);
  const [scores, setScores] = useState<{ X: number; O: number; draws: number }>({
    X: 0,
    O: 0,
    draws: 0,
  });
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [matchLog, setMatchLog] = useState<MatchRecord[]>([]);

  // Google Auth & Sheets state
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [spreadsheet, setSpreadsheet] = useState<SpreadsheetMetadata | null>(null);
  const [selectedTab, setSelectedTab] = useState<string>('');
  const [sheetInput, setSheetInput] = useState<string>('');
  const [sheetRows, setSheetRows] = useState<string[][]>([]);
  const [isCreatingSheet, setIsCreatingSheet] = useState(false);
  const [isConnectingSheet, setIsConnectingSheet] = useState(false);
  const [isLoadingRows, setIsLoadingRows] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [sheetSuccess, setSheetSuccess] = useState<string | null>(null);

  // Explicit confirmation modal state for mutating Sheets API calls
  const [pendingSaveRecord, setPendingSaveRecord] = useState<MatchRecord | null>(null);
  const [isSavingRow, setIsSavingRow] = useState(false);

  // Standalone HTML export & Share QR modals
  const [isHtmlModalOpen, setIsHtmlModalOpen] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser) => {
        setUser(signedInUser);
        setNeedsAuth(false);
      },
      () => {
        setUser(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const playerNamesByMark = useMemo(() => {
    const p1 = player1Name.trim() || 'Player 1';
    const p2 = player2Name.trim() || 'Player 2';
    return player1Mark === 'X' ? { X: p1, O: p2 } : { X: p2, O: p1 };
  }, [player1Name, player2Name, player1Mark]);

  const player2Mark: Mark = player1Mark === 'X' ? 'O' : 'X';
  const movesCount = board.filter(Boolean).length;
  const isMidRound = movesCount > 0 && roundState === 'PLAYING';
  const latestMatch = matchLog[0] ?? null;

  const handleSelectPlayer1Mark = (mark: Mark) => {
    if (isMidRound) return;
    setPlayer1Mark(mark);
  };

  const handleSwapMarks = () => {
    if (isMidRound) return;
    setPlayer1Mark((prev) => (prev === 'X' ? 'O' : 'X'));
  };

  const handleCellClick = (index: number) => {
    if (board[index] !== null || roundState === 'ROUND_OVER') return;

    const nextBoard = [...board];
    nextBoard[index] = currentTurn;
    setBoard(nextBoard);

    const evaluation = evaluateBoard(nextBoard);
    if (evaluation.winner) {
      setRoundState('ROUND_OVER');
      setWinningLine(evaluation.line);
      setRoundWinner(evaluation.winner);

      if (evaluation.winner === 'DRAW') {
        playDrawSound(soundEnabled);
        setScores((prev) => ({ ...prev, draws: prev.draws + 1 }));
      } else {
        playWinSound(soundEnabled);
        const winMark = evaluation.winner;
        setScores((prev) => ({ ...prev, [winMark]: prev[winMark] + 1 }));
      }

      const winnerDisplay =
        evaluation.winner === 'DRAW' ? 'Draw' : playerNamesByMark[evaluation.winner];
      const outcomeText =
        evaluation.winner === 'DRAW'
          ? 'Draw'
          : `${playerNamesByMark[evaluation.winner]} (${evaluation.winner}) won`;

      const record: MatchRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: formatTimestamp(new Date()),
        playerX: playerNamesByMark.X,
        playerO: playerNamesByMark.O,
        winnerName: winnerDisplay,
        outcome: outcomeText,
        movesCount: nextBoard.filter(Boolean).length,
        boardSnapshot: formatBoardSnapshot(nextBoard),
        savedToSheet: false,
      };

      setMatchLog((prev) => [record, ...prev]);
    } else {
      playMoveSound(currentTurn, soundEnabled);
      setCurrentTurn(currentTurn === 'X' ? 'O' : 'X');
    }
  };

  const handleNewRound = () => {
    setBoard(Array(9).fill(null));
    setCurrentTurn('X');
    setRoundState('PLAYING');
    setWinningLine(null);
    setRoundWinner(null);
  };

  const handleResetScores = () => {
    handleNewRound();
    setScores({ X: 0, O: 0, draws: 0 });
  };

  const loadRowsForTab = useCallback(
    async (token: string, spreadsheetId: string, tabName: string) => {
      setIsLoadingRows(true);
      setSheetError(null);
      try {
        const rows = await readSheetRows(token, spreadsheetId, tabName);
        setSheetRows(rows);
      } catch (err) {
        setSheetError(err instanceof Error ? err.message : 'Unable to read rows from sheet.');
      } finally {
        setIsLoadingRows(false);
      }
    },
    []
  );

  const handleSignIn = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setNeedsAuth(false);
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setNeedsAuth(true);
    setSpreadsheet(null);
    setSelectedTab('');
    setSheetRows([]);
    setSheetSuccess(null);
    setSheetError(null);
  };

  const handleCreateSpreadsheet = async () => {
    const token = getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }

    setIsCreatingSheet(true);
    setSheetError(null);
    setSheetSuccess(null);
    try {
      const meta = await createMatchSpreadsheet(token, 'X & O Match Results');
      const firstTab = meta.sheets[0]?.title ?? 'Matches';
      setSpreadsheet(meta);
      setSelectedTab(firstTab);
      setSheetInput(meta.spreadsheetId);
      setSheetSuccess(`Created "${meta.title}" and added column headers.`);
      await loadRowsForTab(token, meta.spreadsheetId, firstTab);
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : 'Failed to create Google Sheet.');
    } finally {
      setIsCreatingSheet(false);
    }
  };

  const handleConnectSpreadsheet = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }

    const id = extractSpreadsheetId(sheetInput);
    if (!id) {
      setSheetError('Please paste a Google Sheet URL or Spreadsheet ID.');
      return;
    }

    setIsConnectingSheet(true);
    setSheetError(null);
    setSheetSuccess(null);
    try {
      const meta = await getSpreadsheetMetadata(token, id);
      const firstTab = meta.sheets[0]?.title ?? '';
      if (!firstTab) {
        throw new Error('This spreadsheet has no accessible worksheet tabs.');
      }
      setSpreadsheet(meta);
      setSelectedTab(firstTab);
      setSheetSuccess(`Connected to "${meta.title}".`);
      await loadRowsForTab(token, meta.spreadsheetId, firstTab);
    } catch (err) {
      setSheetError(
        err instanceof Error
          ? err.message
          : 'Could not open that Google Sheet. Check the URL or permissions.'
      );
    } finally {
      setIsConnectingSheet(false);
    }
  };

  const handleTabChange = async (newTab: string) => {
    setSelectedTab(newTab);
    const token = getAccessToken();
    if (token && spreadsheet) {
      await loadRowsForTab(token, spreadsheet.spreadsheetId, newTab);
    }
  };

  const handleRequestSave = (record: MatchRecord) => {
    setSheetError(null);
    setSheetSuccess(null);
    if (needsAuth || !getAccessToken()) {
      setSheetError('Sign in with Google first to save results to your Google Sheet.');
      document.getElementById('sheets')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (!spreadsheet || !selectedTab) {
      setSheetError('Create a new Google Sheet or connect an existing one first.');
      document.getElementById('sheets')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    setPendingSaveRecord(record);
  };

  const handleConfirmSaveRow = async () => {
    if (!pendingSaveRecord || !spreadsheet || !selectedTab) return;
    const token = getAccessToken();
    if (!token) {
      setPendingSaveRecord(null);
      setNeedsAuth(true);
      return;
    }

    setIsSavingRow(true);
    setSheetError(null);
    try {
      await appendMatchRow(token, spreadsheet.spreadsheetId, selectedTab, pendingSaveRecord);
      const savedId = pendingSaveRecord.id;
      setMatchLog((prev) =>
        prev.map((m) => (m.id === savedId ? { ...m, savedToSheet: true } : m))
      );
      setSheetSuccess(
        `Saved "${pendingSaveRecord.outcome}" to ${spreadsheet.title} (${selectedTab}).`
      );
      setPendingSaveRecord(null);
      await loadRowsForTab(token, spreadsheet.spreadsheetId, selectedTab);
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : 'Failed to append row to Google Sheet.');
      setPendingSaveRecord(null);
    } finally {
      setIsSavingRow(false);
    }
  };

  const handleDownloadCsv = () => {
    const header = ['Timestamp', 'Player X', 'Player O', 'Winner', 'Outcome', 'Moves', 'Board'];
    const rows = matchLog.map((m) => [
      m.timestamp,
      m.playerX,
      m.playerO,
      m.winnerName,
      m.outcome,
      String(m.movesCount),
      m.boardSnapshot,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'x-and-o-match-results.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const statusMessage = useMemo(() => {
    if (roundState === 'ROUND_OVER') {
      if (roundWinner === 'DRAW') {
        return 'Match ended in a draw';
      }
      if (roundWinner) {
        return `Winner: ${playerNamesByMark[roundWinner]} (${roundWinner})`;
      }
    }
    return `Current turn: ${playerNamesByMark[currentTurn]} (${currentTurn})`;
  }, [roundState, roundWinner, playerNamesByMark, currentTurn]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-3.5">
          <a
            href="#play"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            X &amp; O Matchbook
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#play"
              className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Game Board
            </a>
            <a
              href="#sheets"
              className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Google Sheets
            </a>
            <a
              href="#history"
              className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Match Log
            </a>
            <button
              type="button"
              onClick={() => setIsHtmlModalOpen(true)}
              className="cursor-pointer transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Single HTML
            </button>
            <button
              type="button"
              onClick={() => setIsQrModalOpen(true)}
              className="cursor-pointer transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Share QR
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            {needsAuth ? (
              <GoogleSignInButton
                onClick={handleSignIn}
                disabled={isLoggingIn}
                label={isLoggingIn ? 'Signing in...' : 'Sign in with Google'}
              />
            ) : (
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0"
              >
                Sign out
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:py-10">
        {/* Main 2-Column Workspace */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Player Setup, Scoreboard, and Game Board */}
          <section
            id="play"
            className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-6">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
                  Two-Player X &amp; O
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  Enter both player names, choose X or O, and log finished matches to Google Sheets.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSoundEnabled((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0"
                aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              >
                {soundEnabled ? (
                  <Volume2 className="h-4 w-4 text-slate-600" />
                ) : (
                  <VolumeX className="h-4 w-4 text-slate-400" />
                )}
                <span>{soundEnabled ? 'Sound On' : 'Muted'}</span>
              </button>
            </div>

            {/* Player Names & Mark Selection */}
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="player1-name"
                  className="block text-xs font-semibold text-slate-600"
                >
                  Player 1 Name
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    id="player1-name"
                    type="text"
                    value={player1Name}
                    onChange={(e) => setPlayer1Name(e.target.value)}
                    placeholder="Enter Player 1 name"
                    maxLength={28}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                  <div
                    className="flex items-center rounded-lg bg-slate-100 p-1 shrink-0"
                    role="group"
                    aria-label="Player 1 mark selection"
                  >
                    <button
                      type="button"
                      disabled={isMidRound}
                      onClick={() => handleSelectPlayer1Mark('X')}
                      className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        player1Mark === 'X'
                          ? 'bg-white text-blue-600 shadow-xs'
                          : 'text-slate-500 hover:text-slate-900'
                      } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      X
                    </button>
                    <button
                      type="button"
                      disabled={isMidRound}
                      onClick={() => handleSelectPlayer1Mark('O')}
                      className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        player1Mark === 'O'
                          ? 'bg-white text-amber-600 shadow-xs'
                          : 'text-slate-500 hover:text-slate-900'
                      } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      O
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="player2-name"
                  className="block text-xs font-semibold text-slate-600"
                >
                  Player 2 Name
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    id="player2-name"
                    type="text"
                    value={player2Name}
                    onChange={(e) => setPlayer2Name(e.target.value)}
                    placeholder="Enter Player 2 name"
                    maxLength={28}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                  <button
                    type="button"
                    disabled={isMidRound}
                    onClick={handleSwapMarks}
                    title="Swap X and O between players"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap shrink-0"
                  >
                    <span className={player2Mark === 'X' ? 'text-blue-600' : 'text-amber-600'}>
                      {player2Mark}
                    </span>
                    <ArrowLeftRight className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                </div>
              </div>
            </div>

            {isMidRound && (
              <p className="mt-2 text-xs text-slate-500">
                Mark selection is locked during an active round. Finish or reset the board to swap X and O.
              </p>
            )}

            {/* Clean Typographic Scoreboard */}
            <div className="mt-6 grid grid-cols-3 divide-x divide-slate-200 border-t border-b border-slate-200 py-4 text-center">
              <div className="px-2">
                <div className="truncate text-xs font-medium text-slate-500">
                  {playerNamesByMark.X} <span className="font-bold text-blue-600">· X</span>
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                  {scores.X}
                </div>
              </div>
              <div className="px-2">
                <div className="text-xs font-medium text-slate-500">Draws</div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-700">
                  {scores.draws}
                </div>
              </div>
              <div className="px-2">
                <div className="truncate text-xs font-medium text-slate-500">
                  {playerNamesByMark.O} <span className="font-bold text-amber-600">· O</span>
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                  {scores.O}
                </div>
              </div>
            </div>

            {/* Active Turn / Round Result Bar */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-100/90 px-4 py-3">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900">
                {roundState === 'PLAYING' ? (
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-md font-display text-sm font-bold ${
                      currentTurn === 'X'
                        ? 'bg-blue-600 text-white'
                        : 'bg-amber-600 text-white'
                    }`}
                  >
                    {currentTurn}
                  </span>
                ) : roundWinner === 'DRAW' ? (
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-700 font-display text-xs font-bold text-white">
                    =
                  </span>
                ) : (
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-emerald-600 font-display text-sm font-bold text-white">
                    {roundWinner}
                  </span>
                )}
                <span>{statusMessage}</span>
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                Moves: {movesCount}/9
              </span>
            </div>

            {/* Dominant Visual Anchor: 3x3 Board */}
            <div className="mt-6">
              <GameBoard
                board={board}
                currentTurn={currentTurn}
                winningLine={winningLine}
                isRoundOver={roundState === 'ROUND_OVER'}
                onCellClick={handleCellClick}
              />
            </div>

            {/* Board Actions */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleNewRound}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" />
                {roundState === 'ROUND_OVER' ? 'Play Again' : 'Reset Board'}
              </button>

              {roundState === 'ROUND_OVER' && latestMatch && (
                <button
                  type="button"
                  disabled={latestMatch.savedToSheet}
                  onClick={() => handleRequestSave(latestMatch)}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-emerald-600 whitespace-nowrap shrink-0 ${
                    latestMatch.savedToSheet
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 cursor-default'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
                >
                  {latestMatch.savedToSheet ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Saved to Google Sheet
                    </>
                  ) : (
                    <>
                      <FileSpreadsheet className="h-4 w-4" />
                      Save Result to Google Sheet
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsQrModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0"
              >
                <QrCode className="h-4 w-4 text-blue-600" />
                Share QR
              </button>

              {(scores.X > 0 || scores.O > 0 || scores.draws > 0) && (
                <button
                  type="button"
                  onClick={handleResetScores}
                  className="rounded-lg px-3 py-2.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 whitespace-nowrap shrink-0"
                >
                  Reset Scores
                </button>
              )}
            </div>
          </section>

          {/* Right Column: Google Sheets Integration */}
          <aside
            id="sheets"
            className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 lg:col-span-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-5">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Google Sheets Sync
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Save match results directly into a Google Sheet with your permission.
                </p>
              </div>
              <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-600" />
            </div>

            {authError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                {authError}
              </div>
            )}

            {needsAuth ? (
              <div className="mt-5 space-y-4">
                <p className="text-sm leading-relaxed text-slate-600">
                  Sign in with your Google account to create a new spreadsheet or connect an
                  existing Google Sheet for logging match winners, player names, and move counts.
                </p>
                <GoogleSignInButton
                  onClick={handleSignIn}
                  disabled={isLoggingIn}
                  label={isLoggingIn ? 'Signing in...' : 'Sign in with Google'}
                />
                <div className="border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setIsHtmlModalOpen(true)}
                    className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900"
                  >
                    <Code2 className="h-4 w-4 text-slate-400" />
                    Need a standalone single-file HTML version? View code
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-5 space-y-5">
                {/* Connected User Summary */}
                <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
                  <span className="truncate">
                    Signed in as{' '}
                    <strong className="font-medium text-slate-800">
                      {user?.email ?? user?.displayName ?? 'Google User'}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                  >
                    Switch account
                  </button>
                </div>

                {/* Create or Connect Sheet */}
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={handleCreateSpreadsheet}
                    disabled={isCreatingSheet}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4" />
                    {isCreatingSheet ? 'Creating Google Sheet...' : 'Create New Google Sheet'}
                  </button>

                  <form onSubmit={handleConnectSpreadsheet} className="space-y-2">
                    <label
                      htmlFor="sheet-url-input"
                      className="block text-xs font-medium text-slate-600"
                    >
                      Or paste an existing Google Sheet URL / ID
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="sheet-url-input"
                        type="text"
                        value={sheetInput}
                        onChange={(e) => setSheetInput(e.target.value)}
                        placeholder="https://docs.google.com/spreadsheets/d/..."
                        className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                      />
                      <button
                        type="submit"
                        disabled={isConnectingSheet}
                        className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        {isConnectingSheet ? 'Linking...' : 'Connect'}
                      </button>
                    </div>
                  </form>
                </div>

                {sheetError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
                  >
                    {sheetError}
                  </div>
                )}

                {sheetSuccess && (
                  <div
                    role="status"
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
                  >
                    {sheetSuccess}
                  </div>
                )}

                {/* Active Connected Spreadsheet Info */}
                {spreadsheet && (
                  <div className="space-y-3 border-t border-slate-100 pt-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-500">Connected Sheet</div>
                        <div className="truncate font-display text-base font-semibold text-slate-900">
                          {spreadsheet.title}
                        </div>
                      </div>
                      <a
                        href={`https://docs.google.com/spreadsheets/d/${spreadsheet.spreadsheetId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        Open
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div className="flex flex-1 items-center gap-2">
                        <label
                          htmlFor="sheet-tab-select"
                          className="text-xs font-medium text-slate-500 whitespace-nowrap"
                        >
                          Tab:
                        </label>
                        <select
                          id="sheet-tab-select"
                          value={selectedTab}
                          onChange={(e) => handleTabChange(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                        >
                          {spreadsheet.sheets.map((tab) => (
                            <option key={tab.sheetId} value={tab.title}>
                              {tab.title}
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="button"
                        disabled={isLoadingRows}
                        onClick={() => {
                          const token = getAccessToken();
                          if (token) {
                            loadRowsForTab(token, spreadsheet.spreadsheetId, selectedTab);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <RefreshCw className={`h-3 w-3 ${isLoadingRows ? 'animate-spin' : ''}`} />
                        Refresh
                      </button>
                    </div>

                    {/* Recent Rows Preview from Google Sheet */}
                    <div className="pt-1">
                      <div className="mb-2 text-xs font-semibold text-slate-600">
                        Sheet Preview ({Math.max(0, sheetRows.length - 1)} saved matches)
                      </div>
                      {isLoadingRows ? (
                        <p className="text-xs text-slate-400">Loading rows from Google Sheets...</p>
                      ) : sheetRows.length <= 1 ? (
                        <p className="text-xs text-slate-500">
                          No match rows in this tab yet. Play a round and click Save Result.
                        </p>
                      ) : (
                        <div className="max-h-48 overflow-auto rounded-lg border border-slate-200">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 text-slate-500">
                              <tr>
                                <th className="px-2.5 py-1.5 font-medium">Player X</th>
                                <th className="px-2.5 py-1.5 font-medium">Player O</th>
                                <th className="px-2.5 py-1.5 font-medium">Outcome</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {sheetRows
                                .slice(1)
                                .slice(-5)
                                .reverse()
                                .map((row, idx) => (
                                  <tr key={idx}>
                                    <td className="px-2.5 py-1.5 text-slate-800">{row[1] ?? '-'}</td>
                                    <td className="px-2.5 py-1.5 text-slate-800">{row[2] ?? '-'}</td>
                                    <td className="px-2.5 py-1.5 font-medium text-slate-900">
                                      {row[4] ?? row[3] ?? '-'}
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>

        {/* Session Match Log Section */}
        <section
          id="history"
          className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Session Match Log
              </h2>
              <p className="text-sm text-slate-500">
                Completed rounds from this session · {matchLog.length} total
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsHtmlModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Code2 className="h-3.5 w-3.5" />
                Single HTML Code
              </button>
              <button
                type="button"
                disabled={matchLog.length === 0}
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          {matchLog.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No completed matches yet. Finish a round on the board above to record results here.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-2.5 pr-4 font-medium">Time</th>
                    <th className="py-2.5 pr-4 font-medium">Player X</th>
                    <th className="py-2.5 pr-4 font-medium">Player O</th>
                    <th className="py-2.5 pr-4 font-medium">Outcome</th>
                    <th className="py-2.5 pr-4 font-medium">Moves</th>
                    <th className="py-2.5 pr-4 font-medium">Board</th>
                    <th className="py-2.5 text-right font-medium">Google Sheet</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {matchLog.map((match) => (
                    <tr key={match.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                        {match.timestamp}
                      </td>
                      <td className="py-3 pr-4 font-medium text-blue-700">{match.playerX}</td>
                      <td className="py-3 pr-4 font-medium text-amber-700">{match.playerO}</td>
                      <td className="py-3 pr-4 font-semibold text-slate-900">{match.outcome}</td>
                      <td className="py-3 pr-4 font-mono text-xs tabular-nums text-slate-600">
                        {match.movesCount}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                        {match.boardSnapshot}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        {match.savedToSheet ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Saved
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRequestSave(match)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
                          >
                            Save Row
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Confirmation dialog required before writing to Google Sheets */}
      <SaveConfirmModal
        isOpen={Boolean(pendingSaveRecord)}
        record={pendingSaveRecord}
        spreadsheetTitle={spreadsheet?.title ?? 'Google Sheet'}
        sheetTabName={selectedTab}
        isSaving={isSavingRow}
        onConfirm={handleConfirmSaveRow}
        onCancel={() => setPendingSaveRecord(null)}
      />

      {/* Single-file HTML code export modal */}
      <StandaloneHtmlModal
        isOpen={isHtmlModalOpen}
        onClose={() => setIsHtmlModalOpen(false)}
      />

      {/* Share QR code modal */}
      <ShareQrModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
      />
    </div>
  );
}
