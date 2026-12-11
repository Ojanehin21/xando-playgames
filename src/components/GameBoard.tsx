import React from 'react';

export type Mark = 'X' | 'O';
export type CellValue = Mark | null;

interface GameBoardProps {
  board: CellValue[];
  currentTurn: Mark;
  winningLine: number[] | null;
  isRoundOver: boolean;
  onCellClick: (index: number) => void;
}

const MarkIcon: React.FC<{ mark: Mark; ghost?: boolean }> = ({ mark, ghost = false }) => {
  if (mark === 'X') {
    return (
      <svg
        viewBox="0 0 64 64"
        className={`h-12 w-12 sm:h-14 sm:w-14 ${
          ghost ? 'text-blue-600/20' : 'text-blue-600 animate-mark-in'
        }`}
        fill="none"
        stroke="currentColor"
        strokeWidth="6.5"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <line x1="16" y1="16" x2="48" y2="48" />
        <line x1="48" y1="16" x2="16" y2="48" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 64 64"
      className={`h-12 w-12 sm:h-14 sm:w-14 ${
        ghost ? 'text-amber-600/20' : 'text-amber-600 animate-mark-in'
      }`}
      fill="none"
      stroke="currentColor"
      strokeWidth="6.5"
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="17" />
    </svg>
  );
};

export const GameBoard: React.FC<GameBoardProps> = ({
  board,
  currentTurn,
  winningLine,
  isRoundOver,
  onCellClick,
}) => {
  const rowLabels = ['Top', 'Middle', 'Bottom'];
  const colLabels = ['Left', 'Center', 'Right'];

  return (
    <div
      className="mx-auto grid w-full max-w-[380px] grid-cols-3 gap-2.5 rounded-2xl bg-slate-200/80 p-2.5 sm:gap-3 sm:p-3"
      role="grid"
      aria-label="X and O game board"
    >
      {board.map((cell, idx) => {
        const isWinningCell = winningLine?.includes(idx) ?? false;
        const isDimmed = isRoundOver && winningLine !== null && !isWinningCell;
        const canPlace = !cell && !isRoundOver;
        const rowName = rowLabels[Math.floor(idx / 3)];
        const colName = colLabels[idx % 3];

        return (
          <button
            key={idx}
            type="button"
            disabled={!canPlace}
            onClick={() => onCellClick(idx)}
            aria-label={`${rowName} ${colName} square${cell ? `, marked ${cell}` : ', empty'}`}
            className={`group relative flex aspect-square min-h-[88px] items-center justify-center rounded-xl transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
              isWinningCell
                ? cell === 'X'
                  ? 'bg-blue-50 ring-2 ring-blue-600 shadow-sm'
                  : 'bg-amber-50 ring-2 ring-amber-600 shadow-sm'
                : 'bg-white shadow-xs'
            } ${
              canPlace
                ? 'cursor-pointer hover:bg-slate-50 active:scale-[0.97]'
                : 'cursor-default'
            } ${isDimmed ? 'opacity-55' : 'opacity-100'}`}
          >
            {cell ? (
              <MarkIcon mark={cell} />
            ) : canPlace ? (
              <span className="opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                <MarkIcon mark={currentTurn} ghost />
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
};
