export function buildStandaloneHtmlCode(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>X &amp; O Matchbook</title>
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      --x-color: #2563eb;
      --o-color: #d97706;
      --save: #059669;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: var(--bg);
      color: var(--text);
      padding: 24px 16px;
    }
    .container {
      max-width: 920px;
      margin: 0 auto;
      display: grid;
      grid-template-columns: 1fr;
      gap: 24px;
    }
    @media (min-width: 820px) {
      .container { grid-template-columns: 1.15fr 0.85fr; align-items: start; }
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 20px;
    }
    h1 { margin: 0 0 6px; font-size: 24px; }
    h2 { margin: 0 0 12px; font-size: 16px; }
    p.sub { margin: 0 0 18px; color: var(--muted); font-size: 14px; }
    .setup-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-bottom: 16px;
    }
    label { display: block; font-size: 12px; font-weight: 600; color: var(--muted); margin-bottom: 4px; }
    input[type="text"], input[type="url"] {
      width: 100%;
      padding: 9px 11px;
      border: 1px solid var(--border);
      border-radius: 8px;
      font-size: 14px;
    }
    .mark-toggle {
      display: inline-flex;
      gap: 4px;
      background: #f1f5f9;
      padding: 3px;
      border-radius: 8px;
      margin-top: 6px;
    }
    .mark-toggle button {
      border: 0;
      padding: 5px 12px;
      border-radius: 6px;
      font-weight: 700;
      cursor: pointer;
      background: transparent;
      color: var(--muted);
    }
    .mark-toggle button.active-x { background: #fff; color: var(--x-color); box-shadow: 0 1px 2px rgba(0,0,0,0.08); }
    .mark-toggle button.active-o { background: #fff; color: var(--o-color); box-shadow: 0 1px 2px rgba(0,0,0,0.08); }
    .status-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 14px;
      border-radius: 10px;
      background: #f1f5f9;
      margin-bottom: 16px;
      font-weight: 600;
      font-size: 14px;
    }
    .board {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      max-width: 340px;
      margin: 0 auto 18px;
      background: #e2e8f0;
      padding: 10px;
      border-radius: 14px;
    }
    .cell {
      aspect-ratio: 1;
      border: 0;
      border-radius: 10px;
      background: #fff;
      font-size: 44px;
      font-weight: 800;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .cell.x { color: var(--x-color); }
    .cell.o { color: var(--o-color); }
    .cell.win { background: #ecfdf5; outline: 2px solid var(--save); }
    .actions { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
    .btn {
      border: 1px solid var(--border);
      background: #fff;
      color: var(--text);
      padding: 9px 14px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn.primary { background: var(--save); border-color: var(--save); color: #fff; }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 12px; }
    th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid var(--border); }
    th { color: var(--muted); font-weight: 600; font-size: 12px; }
    .note { font-size: 12px; color: var(--muted); line-height: 1.5; margin-top: 10px; }
  </style>
</head>
<body>
  <div class="container">
    <section class="card">
      <h1>X &amp; O</h1>
      <p class="sub">Enter both player names, pick X or O, and play.</p>
      <div class="setup-grid">
        <div>
          <label for="p1">Player 1 Name</label>
          <input id="p1" type="text" value="Player 1" />
          <div class="mark-toggle">
            <button id="p1X" type="button" class="active-x">X</button>
            <button id="p1O" type="button">O</button>
          </div>
        </div>
        <div>
          <label for="p2">Player 2 Name</label>
          <input id="p2" type="text" value="Player 2" />
          <div style="margin-top:10px;font-size:13px;color:var(--muted)">
            Assigned mark: <strong id="p2MarkLabel" style="color:var(--o-color)">O</strong>
          </div>
        </div>
      </div>

      <div class="status-bar">
        <span id="statusText">Turn: Player 1 (X)</span>
        <span id="scoreText">X: 0 · Draws: 0 · O: 0</span>
      </div>

      <div class="board" id="board"></div>

      <div class="actions">
        <button class="btn" id="resetBtn" type="button">New Round</button>
        <button class="btn primary" id="saveBtn" type="button" disabled>Save Result to Sheet</button>
        <button class="btn" id="csvBtn" type="button">Download CSV for Google Sheets</button>
      </div>
    </section>

    <section class="card">
      <h2>Google Sheet Sync (Apps Script Web App)</h2>
      <label for="webhookUrl">Apps Script Web App URL (optional)</label>
      <input id="webhookUrl" type="url" placeholder="https://script.google.com/macros/s/.../exec" />
      <p class="note">
        Paste a Google Apps Script Web App URL tied to your Google Sheet to save each match directly, or click <strong>Download CSV for Google Sheets</strong> to import the full match log.
      </p>
      <div id="saveMsg" class="note" style="color:var(--save);font-weight:600"></div>

      <h2 style="margin-top:20px">Match History</h2>
      <table>
        <thead>
          <tr><th>X</th><th>O</th><th>Outcome</th></tr>
        </thead>
        <tbody id="historyBody">
          <tr><td colspan="3" style="color:var(--muted)">No completed matches yet.</td></tr>
        </tbody>
      </table>
    </section>
  </div>

  <script>
    const WIN_LINES = [
      [0,1,2],[3,4,5],[6,7,8],
      [0,3,6],[1,4,7],[2,5,8],
      [0,4,8],[2,4,6]
    ];

    let board = Array(9).fill(null);
    let turn = 'X';
    let p1Mark = 'X';
    let scores = { X: 0, O: 0, draws: 0 };
    let matches = [];
    let roundFinished = false;
    let lastMatchSaved = false;

    const p1Input = document.getElementById('p1');
    const p2Input = document.getElementById('p2');
    const p1XBtn = document.getElementById('p1X');
    const p1OBtn = document.getElementById('p1O');
    const p2MarkLabel = document.getElementById('p2MarkLabel');
    const statusText = document.getElementById('statusText');
    const scoreText = document.getElementById('scoreText');
    const boardEl = document.getElementById('board');
    const resetBtn = document.getElementById('resetBtn');
    const saveBtn = document.getElementById('saveBtn');
    const csvBtn = document.getElementById('csvBtn');
    const webhookUrl = document.getElementById('webhookUrl');
    const saveMsg = document.getElementById('saveMsg');
    const historyBody = document.getElementById('historyBody');

    function getPlayers() {
      const n1 = p1Input.value.trim() || 'Player 1';
      const n2 = p2Input.value.trim() || 'Player 2';
      return p1Mark === 'X' ? { X: n1, O: n2 } : { X: n2, O: n1 };
    }

    function setP1Mark(mark) {
      p1Mark = mark;
      p1XBtn.className = mark === 'X' ? 'active-x' : '';
      p1OBtn.className = mark === 'O' ? 'active-o' : '';
      const p2Mark = mark === 'X' ? 'O' : 'X';
      p2MarkLabel.textContent = p2Mark;
      p2MarkLabel.style.color = p2Mark === 'X' ? 'var(--x-color)' : 'var(--o-color)';
      updateStatus();
    }

    p1XBtn.onclick = () => setP1Mark('X');
    p1OBtn.onclick = () => setP1Mark('O');
    p1Input.oninput = updateStatus;
    p2Input.oninput = updateStatus;

    function checkWinner() {
      for (const line of WIN_LINES) {
        const [a,b,c] = line;
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
          return { winner: board[a], line };
        }
      }
      if (board.every(Boolean)) return { winner: 'DRAW', line: null };
      return null;
    }

    function updateStatus(result) {
      const players = getPlayers();
      scoreText.textContent = \`X: \${scores.X} · Draws: \${scores.draws} · O: \${scores.O}\`;
      if (result) {
        statusText.textContent = result.winner === 'DRAW'
          ? 'Result: Draw'
          : \`Winner: \${players[result.winner]} (\${result.winner})\`;
      } else if (!roundFinished) {
        statusText.textContent = \`Turn: \${players[turn]} (\${turn})\`;
      }
    }

    function renderBoard(winLine = null) {
      boardEl.innerHTML = '';
      board.forEach((val, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cell' + (val ? ' ' + val.toLowerCase() : '') + (winLine && winLine.includes(idx) ? ' win' : '');
        btn.textContent = val || '';
        btn.disabled = Boolean(val) || roundFinished;
        btn.onclick = () => makeMove(idx);
        boardEl.appendChild(btn);
      });
    }

    function renderHistory() {
      if (!matches.length) return;
      historyBody.innerHTML = matches.map(m =>
        \`<tr><td>\${m.playerX}</td><td>\${m.playerO}</td><td>\${m.outcome}</td></tr>\`
      ).join('');
    }

    function makeMove(idx) {
      if (board[idx] || roundFinished) return;
      board[idx] = turn;
      const result = checkWinner();
      if (result) {
        roundFinished = true;
        lastMatchSaved = false;
        const players = getPlayers();
        if (result.winner === 'DRAW') scores.draws++;
        else scores[result.winner]++;
        const record = {
          timestamp: new Date().toISOString(),
          playerX: players.X,
          playerO: players.O,
          winner: result.winner === 'DRAW' ? 'Draw' : players[result.winner],
          outcome: result.winner === 'DRAW' ? 'Draw' : \`\${players[result.winner]} (\${result.winner}) won\`,
          moves: board.filter(Boolean).length
        };
        matches.unshift(record);
        saveBtn.disabled = false;
        saveMsg.textContent = '';
        renderBoard(result.line);
        updateStatus(result);
        renderHistory();
      } else {
        turn = turn === 'X' ? 'O' : 'X';
        renderBoard();
        updateStatus();
      }
    }

    resetBtn.onclick = () => {
      board = Array(9).fill(null);
      turn = 'X';
      roundFinished = false;
      saveBtn.disabled = true;
      saveMsg.textContent = '';
      renderBoard();
      updateStatus();
    };

    saveBtn.onclick = async () => {
      if (!matches.length || lastMatchSaved) return;
      const latest = matches[0];
      const url = webhookUrl.value.trim();
      if (!url) {
        saveMsg.textContent = 'Enter your Google Apps Script Web App URL above or use Download CSV.';
        return;
      }
      if (!confirm(\`Save match (\${latest.outcome}) to Google Sheet?\`)) return;
      await fetch(url, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(latest)
      });
      lastMatchSaved = true;
      saveBtn.disabled = true;
      saveMsg.textContent = 'Sent match row to Google Sheet.';
    };

    csvBtn.onclick = () => {
      const rows = [['Timestamp','Player X','Player O','Winner','Outcome','Moves']];
      matches.forEach(m => rows.push([m.timestamp, m.playerX, m.playerO, m.winner, m.outcome, m.moves]));
      const csv = rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'x-and-o-results.csv';
      a.click();
    };

    renderBoard();
    updateStatus();
  </script>
</body>
</html>`;
}
