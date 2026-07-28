import { useState, useEffect, useRef } from 'react';
import Peer from 'peerjs';
import './App.css';

// SPASIAL & NUMERIK: Chess Pieces & Symbols
const PIECES = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟'
};

const PIECE_VALUES = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };

// Initial 8x8 Chess Board Setup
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

// SPASIAL & LOGIKA: Move Generation Engine
function getRawValidMoves(r, c, board) {
  const piece = board[r][c];
  if (!piece) return [];

  const color = piece[0]; // 'w' or 'b'
  const type = piece[1];  // 'P', 'N', 'B', 'R', 'Q', 'K'
  const moves = [];

  const inBounds = (row, col) => row >= 0 && row < 8 && col >= 0 && col < 8;
  const isEnemy = (row, col) => board[row][col] && board[row][col][0] !== color;
  const isEmpty = (row, col) => !board[row][col];

  // PAWN
  if (type === 'P') {
    const dir = color === 'w' ? -1 : 1;
    const startRow = color === 'w' ? 6 : 1;

    // 1 step forward
    if (inBounds(r + dir, c) && isEmpty(r + dir, c)) {
      moves.push([r + dir, c]);
      // 2 steps forward from initial rank
      if (r === startRow && isEmpty(r + 2 * dir, c)) {
        moves.push([r + 2 * dir, c]);
      }
    }
    // Diagonal captures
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
    if (type === 'B' || type === 'Q') {
      dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    }
    if (type === 'R' || type === 'Q') {
      dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    }

    dirs.forEach(([dr, dc]) => {
      let nr = r + dr, nc = c + dc;
      while (inBounds(nr, nc)) {
        if (isEmpty(nr, nc)) {
          moves.push([nr, nc]);
        } else {
          if (isEnemy(nr, nc)) moves.push([nr, nc]);
          break; // Blocked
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

// LOGIKA: Check if king of given color is in check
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

// Filter moves that leave king in check
function getLegalMoves(r, c, board) {
  const piece = board[r][c];
  if (!piece) return [];
  const color = piece[0];
  const rawMoves = getRawValidMoves(r, c, board);

  return rawMoves.filter(([tr, tc]) => {
    // Simulate move
    const newBoard = board.map(row => [...row]);
    newBoard[tr][tc] = newBoard[r][c];
    newBoard[r][c] = null;
    return !isKingInCheck(color, newBoard);
  });
}

function App() {
  // Connection state: NONE, HOST, PLAYER, LOCAL
  const [role, setRole] = useState('NONE'); 
  const [myId, setMyId] = useState('');
  const [joinId, setJoinId] = useState('');
  const [playerColor, setPlayerColor] = useState('w'); // Host 'w', Player 'b', Local 'w'
  const [connectionError, setConnectionError] = useState('');

  // Game State
  const [board, setBoard] = useState(INITIAL_BOARD);
  const [turn, setTurn] = useState('w'); // 'w' or 'b'
  const [selectedSquare, setSelectedSquare] = useState(null); // [r, c]
  const [validMoves, setValidMoves] = useState([]);
  const [lastMove, setLastMove] = useState(null); // { from: [r,c], to: [r,c] }
  const [capturedWhite, setCapturedWhite] = useState([]);
  const [capturedBlack, setCapturedBlack] = useState([]);
  const [moveHistory, setMoveHistory] = useState([]);
  const [gameStatus, setGameStatus] = useState('PLAYING'); // PLAYING, CHECK, CHECKMATE, STALEMATE

  // LOGIKA: Refs to avoid stale closures in PeerJS event listeners
  const boardRef = useRef(INITIAL_BOARD);
  const turnRef = useRef('w');
  const roleRef = useRef('NONE');
  const playerColorRef = useRef('w');

  const peerRef = useRef(null);
  const connRef = useRef(null);

  const updateGameState = (newBoard, newTurn, newLastMove, newMoveHistory, newCapWhite, newCapBlack) => {
    boardRef.current = newBoard;
    turnRef.current = newTurn;
    setBoard(newBoard);
    setTurn(newTurn);
    if (newLastMove !== undefined) setLastMove(newLastMove);
    if (newMoveHistory !== undefined) setMoveHistory(newMoveHistory);
    if (newCapWhite !== undefined) setCapturedWhite(newCapWhite);
    if (newCapBlack !== undefined) setCapturedBlack(newCapBlack);

    // Check game status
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
      setGameStatus(inCheck ? `CHECKMATE! ${newTurn === 'w' ? 'Hitam' : 'Putih'} Menang! 🎉` : 'STALEMATE! Remis!');
    } else if (inCheck) {
      setGameStatus(`CHECK! Raja ${newTurn === 'w' ? 'Putih' : 'Hitam'} terancam!`);
    } else {
      setGameStatus('PLAYING');
    }
  };

  // --- LOGIKA: LOCAL GAME START ---
  const startLocalGame = () => {
    setRole('LOCAL');
    roleRef.current = 'LOCAL';
    setPlayerColor('w');
    playerColorRef.current = 'w';
    updateGameState(INITIAL_BOARD, 'w', null, [], [], []);
  };

  // --- LOGIKA: P2P HOST ONLINE ---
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
      playerColorRef.current = 'w';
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

  // --- LOGIKA: P2P JOIN PLAYER ONLINE ---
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
      setPlayerColor('b'); // Joined player plays Black
      playerColorRef.current = 'b';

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

  // --- LOGIKA: EXECUTE MOVE ---
  const makeMove = (from, to) => {
    const [fr, fc] = from;
    const [tr, tc] = to;
    const currentBoard = boardRef.current;
    const movingPiece = currentBoard[fr][fc];
    const targetPiece = currentBoard[tr][tc];

    const newBoard = currentBoard.map(row => [...row]);
    newBoard[tr][tc] = movingPiece;
    newBoard[fr][fc] = null;

    // Pawn promotion to Queen automatically
    if (movingPiece[1] === 'P' && (tr === 0 || tr === 7)) {
      newBoard[tr][tc] = `${movingPiece[0]}Q`;
    }

    // Track captured pieces
    let newCapWhite = [...capturedWhite];
    let newCapBlack = [...capturedBlack];
    if (targetPiece) {
      if (targetPiece[0] === 'w') newCapWhite.push(targetPiece);
      else newCapBlack.push(targetPiece);
    }

    // Notation string e.g. "e2-e4"
    const files = ['a','b','c','d','e','f','g','h'];
    const notation = `${PIECES[movingPiece]} ${files[fc]}${8-fr} ➔ ${files[tc]}${8-tr}`;
    const newHistory = [...moveHistory, notation];

    const nextTurn = turnRef.current === 'w' ? 'b' : 'w';

    updateGameState(newBoard, nextTurn, { from, to }, newHistory, newCapWhite, newCapBlack);

    // Send move to P2P peer if online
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

    updateGameState(newBoard, nextTurn, { from, to }, newHistory, newCapWhite, newCapBlack);
  };

  // --- SPASIAL & LOGIKA: SQUARE CLICK HANDLER ---
  const handleSquareClick = (r, c) => {
    if (gameStatus.includes('CHECKMATE') || gameStatus.includes('STALEMATE')) return;

    // Check whose turn it is
    if (role !== 'LOCAL' && turn !== playerColor) return;

    // If square selected, check if (r, c) is a valid move target
    if (selectedSquare) {
      const [sr, sc] = selectedSquare;
      const isValid = validMoves.some(([vr, vc]) => vr === r && vc === c);

      if (isValid) {
        makeMove(selectedSquare, [r, c]);
        setSelectedSquare(null);
        setValidMoves([]);
        return;
      }
    }

    // Select piece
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

  // NUMERIK: Calculate Material Advantage Difference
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

  // MAIN MENU RENDERER
  if (role === 'NONE') {
    return (
      <div className="app-container center">
        <div className="card menu-card">
          <h1 className="logo-title">♟️ CATUR MULTIPLAYER</h1>
          <p className="subtitle">Algoritma Spasial 8x8, Evaluasi Numerik & P2P Real-Time</p>

          {connectionError && <div className="error-banner">{connectionError}</div>}

          <div className="mode-selection">
            <button className="btn primary" onClick={startLocalGame}>
              📱 Main 1 HP / Pass & Play
            </button>

            <div className="divider"><span>ATAU ONLINE MULTIPLAYER</span></div>

            <button className="btn secondary" onClick={createHost}>
              ♔ Buat Room Online (Host - Putih)
            </button>

            <div className="join-group">
              <input 
                type="text" 
                placeholder="Masukkan Kode Room" 
                value={joinId} 
                onChange={(e) => setJoinId(e.target.value.toUpperCase())}
                maxLength={5}
              />
              <button className="btn accent" onClick={joinAsPlayer}>
                ♚ Join Room (Hitam)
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
    <div className="app-container">
      {/* HEADER BILLBOARD */}
      <header className="header-billboard">
        <div className="top-bar">
          <h2>♟️ CATUR ONLINE MULTIPLAYER</h2>
          <button className="btn-back" onClick={() => setRole('NONE')}>⬅ Menu Utama</button>
        </div>

        {role === 'HOST' && !connRef.current?.open && (
          <div className="room-banner">
            <span>Bagikan Kode Room Ini Ke Teman:</span>
            <strong className="code-tag">{myId}</strong>
          </div>
        )}

        {/* GAME STATUS BAR */}
        <div className="status-bar">
          <div className={`turn-tag ${turn === 'w' ? 'white-turn' : 'black-turn'}`}>
            Giliran: {turn === 'w' ? '♔ Putih' : '♚ Hitam'} {isMyTurn ? '(Kamu)' : ''}
          </div>

          <div className="material-score">
            {diff > 0 && <span className="score-lead">+ Putih memimpin +{diff}</span>}
            {diff < 0 && <span className="score-lead">+ Hitam memimpin +{Math.abs(diff)}</span>}
            {diff === 0 && <span>Seimbang (0)</span>}
          </div>

          {gameStatus !== 'PLAYING' && (
            <div className="game-alert-badge">{gameStatus}</div>
          )}
        </div>
      </header>

      {/* SPASIAL: 8x8 CHESS BOARD GRID & SIDE PANELS */}
      <main className="game-layout">
        {/* CHESS BOARD */}
        <div className="board-container">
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
                        ${isSelected ? 'selected' : ''} 
                        ${isLastMoved ? 'last-moved' : ''} 
                        ${isKingInCheckSquare ? 'in-check' : ''}`}
                    >
                      {piece && <span className={`piece ${piece[0]}`}>{PIECES[piece]}</span>}
                      {isValidTarget && (
                        <div className={`move-dot ${piece ? 'capture-ring' : ''}`}></div>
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

        {/* SIDE PANEL: MOVE HISTORY & CAPTURED PIECES */}
        <aside className="side-panel">
          <div className="panel-box">
            <h3>⚔️ Bidak Terkemuka</h3>
            <div className="captured-section">
              <div className="cap-row">
                <strong>Putih: </strong>
                {capturedWhite.map((p, i) => <span key={i} className="cap-piece">{PIECES[p]}</span>)}
              </div>
              <div className="cap-row">
                <strong>Hitam: </strong>
                {capturedBlack.map((p, i) => <span key={i} className="cap-piece">{PIECES[p]}</span>)}
              </div>
            </div>
          </div>

          <div className="panel-box history-box">
            <h3>📜 Riwayat Langkah</h3>
            <div className="history-list">
              {moveHistory.length === 0 ? (
                <p className="empty-text">Belum ada langkah dibuat.</p>
              ) : (
                moveHistory.map((m, i) => (
                  <div key={i} className="history-item">
                    <span className="move-num">{i + 1}.</span> {m}
                  </div>
                ))
              )}
            </div>
          </div>

          <button className="btn primary full-width" onClick={() => {
            if (role === 'LOCAL' || role === 'HOST') {
              updateGameState(INITIAL_BOARD, 'w', null, [], [], []);
              if (connRef.current?.open) connRef.current.send({ type: 'RESTART' });
            }
          }}>
            Reset Papan 🔄
          </button>
        </aside>
      </main>
    </div>
  );
}

export default App;
