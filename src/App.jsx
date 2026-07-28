import { useState, useEffect, useRef } from 'react';
import Peer from 'peerjs';
import './App.css';

// SPASIAL & NUMERIK: High Quality Chess Symbols & Values
const PIECES = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟'
};

const PIECE_VALUES = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };

const INITIAL_BOARD = [
  ['bR', 'bN', 'bB', 'bQ', 'bK', 'bB', 'bN', 'bR'],
  ['bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP'],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  ['wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP'],
  ['wR', 'wN', 'wB', 'wQ', 'wK', 'wB', 'wN', 'wR']
];

function generateShortId() {
  return Math.random().toString(36).substring(2, 7).toUpperCase();
}

// WEB AUDIO API SYNTHESIZER FOR ZERO-DEPENDENCY PREMIUM SOUND EFFECTS
function playSound(type) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (type === 'move') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.08);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === 'capture') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(450, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.12);
      gain.gain.setValueAtTime(0.5, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'check') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(600, now);
      osc.frequency.exponentialRampToValueAtTime(200, now + 0.25);
      gain.gain.setValueAtTime(0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (type === 'win') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(400, now);
      osc.frequency.setValueAtTime(523.25, now + 0.1);
      osc.frequency.setValueAtTime(659.25, now + 0.2);
      gain.gain.setValueAtTime(0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
      osc.start(now);
      osc.stop(now + 0.4);
    }
  } catch (e) {
    // Audio Context not allowed before user interaction
  }
}

// SPASIAL & LOGIKA: Move Generation Engine
function getRawValidMoves(r, c, board) {
  const piece = board[r][c];
  if (!piece) return [];

  const color = piece[0]; 
  const type = piece[1];  
  const moves = [];

  const inBounds = (row, col) => row >= 0 && row < 8 && col >= 0 && col < 8;
  const isEnemy = (row, col) => board[row][col] && board[row][col][0] !== color;
  const isEmpty = (row, col) => !board[row][col];

  // PAWN
  if (type === 'P') {
    const dir = color === 'w' ? -1 : 1;
    const startRow = color === 'w' ? 6 : 1;

    if (inBounds(r + dir, c) && isEmpty(r + dir, c)) {
      moves.push([r + dir, c]);
      if (r === startRow && isEmpty(r + 2 * dir, c)) {
        moves.push([r + 2 * dir, c]);
      }
    }
    [-1, 1].forEach(dc => {
      if (inBounds(r + dir, c + dc) && isEnemy(r + dir, c + dc)) {
        moves.push([r + dir, c + dc]);
      }
    });
  }

  // KNIGHT
  if (type === 'N') {
    const offsets = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1]
    ];
    offsets.forEach(([dr, dc]) => {
      const nr = r + dr, nc = c + dc;
      if (inBounds(nr, nc) && (isEmpty(nr, nc) || isEnemy(nr, nc))) {
        moves.push([nr, nc]);
      }
    });
  }

  // BISHOP / ROOK / QUEEN
  if (type === 'B' || type === 'R' || type === 'Q') {
    const dirs = [];
    if (type === 'B' || type === 'Q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    if (type === 'R' || type === 'Q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);

    dirs.forEach(([dr, dc]) => {
      let nr = r + dr, nc = c + dc;
      while (inBounds(nr, nc)) {
        if (isEmpty(nr, nc)) {
          moves.push([nr, nc]);
        } else {
          if (isEnemy(nr, nc)) moves.push([nr, nc]);
          break;
        }
        nr += dr;
        nc += dc;
      }
    });
  }

  // KING
  if (type === 'K') {
    const dirs = [
      [-1, -1], [-1, 0], [-1, 1],
      [0, -1],          [0, 1],
      [1, -1],  [1, 0],  [1, 1]
    ];
    dirs.forEach(([dr, dc]) => {
      const nr = r + dr, nc = c + dc;
      if (inBounds(nr, nc) && (isEmpty(nr, nc) || isEnemy(nr, nc))) {
        moves.push([nr, nc]);
      }
    });
  }

  return moves;
}

function isKingInCheck(color, board) {
  let kingPos = null;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === `${color}K`) {
        kingPos = [r, c];
        break;
      }
    }
  }
  if (!kingPos) return false;

  const enemyColor = color === 'w' ? 'b' : 'w';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] && board[r][c][0] === enemyColor) {
        const enemyMoves = getRawValidMoves(r, c, board);
        if (enemyMoves.some(([mr, mc]) => mr === kingPos[0] && mc === kingPos[1])) {
          return true;
        }
      }
    }
  }
  return false;
}

function getLegalMoves(r, c, board) {
  const piece = board[r][c];
  if (!piece) return [];
  const color = piece[0];
  const rawMoves = getRawValidMoves(r, c, board);

  return rawMoves.filter(([tr, tc]) => {
    const newBoard = board.map(row => [...row]);
    newBoard[tr][tc] = newBoard[r][c];
    newBoard[r][c] = null;
    return !isKingInCheck(color, newBoard);
  });
}

function App() {
  const [role, setRole] = useState('NONE'); // NONE, HOST, PLAYER, LOCAL
  const [myId, setMyId] = useState('');
  const [joinId, setJoinId] = useState('');
  const [playerColor, setPlayerColor] = useState('w');
  const [connectionError, setConnectionError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Game State
  const [board, setBoard] = useState(INITIAL_BOARD);
  const [turn, setTurn] = useState('w'); 
  const [selectedSquare, setSelectedSquare] = useState(null); 
  const [validMoves, setValidMoves] = useState([]);
  const [lastMove, setLastMove] = useState(null); 
  const [capturedWhite, setCapturedWhite] = useState([]);
  const [capturedBlack, setCapturedBlack] = useState([]);
  const [moveHistory, setMoveHistory] = useState([]);
  const [gameStatus, setGameStatus] = useState('PLAYING'); 

  // LOGIKA: Refs to avoid stale closures in PeerJS event listeners
  const boardRef = useRef(INITIAL_BOARD);
  const turnRef = useRef('w');
  const roleRef = useRef('NONE');

  const peerRef = useRef(null);
  const connRef = useRef(null);

  const updateGameState = (newBoard, newTurn, newLastMove, newMoveHistory, newCapWhite, newCapBlack, isCapture = false) => {
    boardRef.current = newBoard;
    turnRef.current = newTurn;
    setBoard(newBoard);
    setTurn(newTurn);
    if (newLastMove !== undefined) setLastMove(newLastMove);
    if (newMoveHistory !== undefined) setMoveHistory(newMoveHistory);
    if (newCapWhite !== undefined) setCapturedWhite(newCapWhite);
    if (newCapBlack !== undefined) setCapturedBlack(newCapBlack);

    const inCheck = isKingInCheck(newTurn, newBoard);
    let hasLegalMove = false;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (newBoard[r][c] && newBoard[r][c][0] === newTurn) {
          if (getLegalMoves(r, c, newBoard).length > 0) {
            hasLegalMove = true;
            break;
          }
        }
      }
      if (hasLegalMove) break;
    }

    if (!hasLegalMove) {
      if (inCheck) {
        setGameStatus(`CHECKMATE! ${newTurn === 'w' ? 'Hitam' : 'Putih'} Menang! 🎉`);
        if (soundEnabled) playSound('win');
      } else {
        setGameStatus('STALEMATE! Remis!');
      }
    } else if (inCheck) {
      setGameStatus(`CHECK! Raja ${newTurn === 'w' ? 'Putih' : 'Hitam'} terancam!`);
      if (soundEnabled) playSound('check');
    } else {
      setGameStatus('PLAYING');
      if (soundEnabled) {
        if (isCapture) playSound('capture');
        else playSound('move');
      }
    }
  };

  const copyRoomCode = () => {
    navigator.clipboard.writeText(myId);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // --- LOCAL GAME START ---
  const startLocalGame = () => {
    setRole('LOCAL');
    roleRef.current = 'LOCAL';
    setPlayerColor('w');
    updateGameState(INITIAL_BOARD, 'w', null, [], [], []);
  };

  // --- HOST ONLINE ---
  const createHost = () => {
    setConnectionError('');
    const id = generateShortId();
    const peer = new Peer(id);
    peerRef.current = peer;

    peer.on('open', (assignedId) => {
      setMyId(assignedId);
      setRole('HOST');
      roleRef.current = 'HOST';
      setPlayerColor('w');
      updateGameState(INITIAL_BOARD, 'w', null, [], [], []);
    });

    peer.on('connection', (conn) => {
      connRef.current = conn;
      conn.on('data', (data) => {
        if (data.type === 'MOVE') {
          handleIncomingMove(data.from, data.to);
        } else if (data.type === 'RESTART') {
          updateGameState(INITIAL_BOARD, 'w', null, [], [], []);
        }
      });
    });

    peer.on('error', (err) => {
      setConnectionError(`Gagal buat room: ${err.message}`);
      setRole('NONE');
    });
  };

  // --- JOIN PLAYER ONLINE ---
  const joinAsPlayer = () => {
    if (!joinId.trim()) {
      setConnectionError('Masukkan kode room dulu!');
      return;
    }
    setConnectionError('');
    const peer = new Peer();
    peerRef.current = peer;

    peer.on('open', (id) => {
      setMyId(id);
      setRole('PLAYER');
      roleRef.current = 'PLAYER';
      setPlayerColor('b'); 

      const conn = peer.connect(joinId.trim().toUpperCase());
      connRef.current = conn;

      conn.on('open', () => {
        updateGameState(INITIAL_BOARD, 'w', null, [], [], []);
      });

      conn.on('data', (data) => {
        if (data.type === 'MOVE') {
          handleIncomingMove(data.from, data.to);
        } else if (data.type === 'RESTART') {
          updateGameState(INITIAL_BOARD, 'w', null, [], [], []);
        }
      });
    });

    peer.on('error', (err) => {
      setConnectionError(`Kode room "${joinId}" tidak ditemukan atau offline.`);
      setRole('NONE');
    });
  };

  // --- EXECUTE MOVE ---
  const makeMove = (from, to) => {
    const [fr, fc] = from;
    const [tr, tc] = to;
    const currentBoard = boardRef.current;
    const movingPiece = currentBoard[fr][fc];
    const targetPiece = currentBoard[tr][tc];
    const isCapture = !!targetPiece;

    const newBoard = currentBoard.map(row => [...row]);
    newBoard[tr][tc] = movingPiece;
    newBoard[fr][fc] = null;

    if (movingPiece[1] === 'P' && (tr === 0 || tr === 7)) {
      newBoard[tr][tc] = `${movingPiece[0]}Q`;
    }

    let newCapWhite = [...capturedWhite];
    let newCapBlack = [...capturedBlack];
    if (targetPiece) {
      if (targetPiece[0] === 'w') newCapWhite.push(targetPiece);
      else newCapBlack.push(targetPiece);
    }

    const files = ['a','b','c','d','e','f','g','h'];
    const notation = `${PIECES[movingPiece]} ${files[fc]}${8-fr} ➔ ${files[tc]}${8-tr}`;
    const newHistory = [...moveHistory, notation];

    const nextTurn = turnRef.current === 'w' ? 'b' : 'w';

    updateGameState(newBoard, nextTurn, { from, to }, newHistory, newCapWhite, newCapBlack, isCapture);

    if (connRef.current && connRef.current.open) {
      connRef.current.send({ type: 'MOVE', from, to });
    }
  };

  const handleIncomingMove = (from, to) => {
    const [fr, fc] = from;
    const [tr, tc] = to;
    const currentBoard = boardRef.current;
    const movingPiece = currentBoard[fr][fc];
    const targetPiece = currentBoard[tr][tc];
    const isCapture = !!targetPiece;

    const newBoard = currentBoard.map(row => [...row]);
    newBoard[tr][tc] = movingPiece;
    newBoard[fr][fc] = null;

    if (movingPiece[1] === 'P' && (tr === 0 || tr === 7)) {
      newBoard[tr][tc] = `${movingPiece[0]}Q`;
    }

    let newCapWhite = [...capturedWhite];
    let newCapBlack = [...capturedBlack];
    if (targetPiece) {
      if (targetPiece[0] === 'w') newCapWhite.push(targetPiece);
      else newCapBlack.push(targetPiece);
    }

    const files = ['a','b','c','d','e','f','g','h'];
    const notation = `${PIECES[movingPiece]} ${files[fc]}${8-fr} ➔ ${files[tc]}${8-tr}`;
    const newHistory = [...moveHistory, notation];

    const nextTurn = turnRef.current === 'w' ? 'b' : 'w';

    updateGameState(newBoard, nextTurn, { from, to }, newHistory, newCapWhite, newCapBlack, isCapture);
  };

  const handleSquareClick = (r, c) => {
    if (gameStatus.includes('CHECKMATE') || gameStatus.includes('STALEMATE')) return;
    if (role !== 'LOCAL' && turn !== playerColor) return;

    if (selectedSquare) {
      const isValid = validMoves.some(([vr, vc]) => vr === r && vc === c);
      if (isValid) {
        makeMove(selectedSquare, [r, c]);
        setSelectedSquare(null);
        setValidMoves([]);
        return;
      }
    }

    const piece = board[r][c];
    if (piece && piece[0] === turn) {
      setSelectedSquare([r, c]);
      const moves = getLegalMoves(r, c, board);
      setValidMoves(moves);
    } else {
      setSelectedSquare(null);
      setValidMoves([]);
    }
  };

  const calcMaterialScore = () => {
    let wScore = 0, bScore = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p) {
          const val = PIECE_VALUES[p[1]] || 0;
          if (p[0] === 'w') wScore += val;
          else bScore += val;
        }
      }
    }
    const diff = wScore - bScore;
    return { wScore, bScore, diff };
  };

  const { diff } = calcMaterialScore();

  // MAIN MENU RENDERER WITH GLASSMORPHISM & NEON GLOW
  if (role === 'NONE') {
    return (
      <div className="app-container center hero-bg">
        <div className="glass-card menu-card animate-fade-in">
          <div className="badge-pill">PREMIUM CHESS SUITE</div>
          <h1 className="logo-title text-gradient">👑 CATUR MULTIPLAYER</h1>
          <p className="subtitle">Real-time P2P • High Precision Moves • Modern UX</p>

          {connectionError && <div className="error-banner glow-red">{connectionError}</div>}

          <div className="mode-selection">
            <button className="btn-glow btn-emerald" onClick={startLocalGame}>
              <span>📱 Main 1 HP (Pass & Play)</span>
            </button>

            <div className="divider"><span>ATAU ONLINE MULTIPLAYER</span></div>

            <button className="btn-glow btn-blue" onClick={createHost}>
              <span>🌐 Buat Room (Host - Putih)</span>
            </button>

            <div className="join-group">
              <input 
                type="text" 
                placeholder="Kode Room (A5X9B)" 
                value={joinId} 
                onChange={(e) => setJoinId(e.target.value.toUpperCase())}
                maxLength={5}
                className="input-glow"
              />
              <button className="btn-glow btn-purple" onClick={joinAsPlayer}>
                <span>♚ Join Room (Hitam)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isMyTurn = (role === 'LOCAL') || (turn === playerColor);
  const filesHeader = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  return (
    <div className="app-container main-game-bg">
      {/* HEADER BILLBOARD */}
      <header className="glass-card header-billboard">
        <div className="top-bar">
          <div className="logo-section">
            <h2 className="text-gradient">👑 CATUR MULTIPLAYER</h2>
            <span className="mode-badge">{role === 'LOCAL' ? 'Local Pass & Play' : `Online P2P (${playerColor === 'w' ? 'Putih' : 'Hitam'})`}</span>
          </div>

          <div className="controls-right">
            <button className="btn-icon" onClick={() => setSoundEnabled(!soundEnabled)} title="Toggle Sound">
              {soundEnabled ? '🔊' : '🔇'}
            </button>
            <button className="btn-glass" onClick={() => setRole('NONE')}>⬅ Menu Utama</button>
          </div>
        </div>

        {role === 'HOST' && !connRef.current?.open && (
          <div className="room-banner-glass">
            <span>Bagikan Kode Room Ini Ke Teman:</span>
            <div className="code-box" onClick={copyRoomCode} title="Klik untuk Salin">
              <strong className="code-tag">{myId}</strong>
              <span className="copy-icon">{copiedCode ? '✓ Tersalin!' : '📋 Copy'}</span>
            </div>
          </div>
        )}

        {/* GAME STATUS BAR */}
        <div className="status-bar-premium">
          <div className={`turn-badge ${turn === 'w' ? 'white-turn' : 'black-turn'} ${isMyTurn ? 'pulse-turn' : ''}`}>
            Turn: {turn === 'w' ? '♔ Putih' : '♚ Hitam'} {isMyTurn ? '(Giliranmu)' : ''}
          </div>

          <div className="material-score">
            {diff > 0 && <span className="score-lead green">+ Putih memimpin (+{diff})</span>}
            {diff < 0 && <span className="score-lead purple">+ Hitam memimpin (+{Math.abs(diff)})</span>}
            {diff === 0 && <span className="score-balanced">Seimbang (0)</span>}
          </div>

          {gameStatus !== 'PLAYING' && (
            <div className="game-alert-badge glow-alert">{gameStatus}</div>
          )}
        </div>
      </header>

      {/* SPASIAL: 8x8 CHESS BOARD GRID & SIDE PANELS */}
      <main className="game-layout">
        {/* CHESS BOARD WITH GLASS FRAME */}
        <div className="board-container">
          <div className="chess-board-frame">
            <div className="chess-board">
              {board.map((row, r) => (
                <div key={r} className="board-row">
                  <span className="rank-label">{8 - r}</span>
                  {row.map((piece, c) => {
                    const isDark = (r + c) % 2 === 1;
                    const isSelected = selectedSquare && selectedSquare[0] === r && selectedSquare[1] === c;
                    const isValidTarget = validMoves.some(([vr, vc]) => vr === r && vc === c);
                    const isLastMoved = lastMove && (
                      (lastMove.from[0] === r && lastMove.from[1] === c) ||
                      (lastMove.to[0] === r && lastMove.to[1] === c)
                    );
                    const isKingInCheckSquare = piece === `${turn}K` && isKingInCheck(turn, board);

                    return (
                      <div
                        key={c}
                        onClick={() => handleSquareClick(r, c)}
                        className={`square ${isDark ? 'dark' : 'light'} 
                          ${isSelected ? 'selected-glow' : ''} 
                          ${isLastMoved ? 'last-moved-highlight' : ''} 
                          ${isKingInCheckSquare ? 'check-pulse' : ''}`}
                      >
                        {piece && (
                          <span className={`piece-symbol ${piece[0]}`}>
                            {PIECES[piece]}
                          </span>
                        )}
                        {isValidTarget && (
                          <div className={`move-dot ${piece ? 'capture-ring' : 'dot-pulse'}`}></div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
              <div className="files-row">
                <span className="corner-spacer"></span>
                {filesHeader.map(f => <span key={f} className="file-label">{f}</span>)}
              </div>
            </div>
          </div>
        </div>

        {/* SIDE PANEL: MOVE HISTORY & CAPTURED PIECES */}
        <aside className="side-panel">
          <div className="glass-card panel-box">
            <h3>⚔️ Bidak Terkemuka</h3>
            <div className="captured-section">
              <div className="cap-row">
                <strong className="w-tag">Putih:</strong>
                <div className="pieces-list">{capturedWhite.map((p, i) => <span key={i} className="cap-piece">{PIECES[p]}</span>)}</div>
              </div>
              <div className="cap-row">
                <strong className="b-tag">Hitam:</strong>
                <div className="pieces-list">{capturedBlack.map((p, i) => <span key={i} className="cap-piece">{PIECES[p]}</span>)}</div>
              </div>
            </div>
          </div>

          <div className="glass-card panel-box history-box">
            <h3>📜 Riwayat Langkah</h3>
            <div className="history-list custom-scrollbar">
              {moveHistory.length === 0 ? (
                <p className="empty-text">Belum ada langkah dibuat.</p>
              ) : (
                moveHistory.map((m, i) => (
                  <div key={i} className="history-item">
                    <span className="move-num">{i + 1}.</span>
                    <span className="move-text">{m}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <button className="btn-glow btn-emerald full-width" onClick={() => {
            if (role === 'LOCAL' || role === 'HOST') {
              updateGameState(INITIAL_BOARD, 'w', null, [], [], []);
              if (connRef.current?.open) connRef.current.send({ type: 'RESTART' });
            }
          }}>
            <span>Reset Papan 🔄</span>
          </button>
        </aside>
      </main>
    </div>
  );
}

export default App;
