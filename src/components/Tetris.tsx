import React, { useEffect, useState, useRef } from "react";
import "../tetris.css";

const ROWS = 20;
const COLS = 10;

type Cell = number; // 0 = empty, >0 = filled (color index)

const PIECES: Record<string, number[][][]> = {
  I: [
    [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
    [[0,0,1,0],[0,0,1,0],[0,0,1,0],[0,0,1,0]],
  ],
  O: [
    [[0,0,0,0],[0,1,1,0],[0,1,1,0],[0,0,0,0]]
  ],
  T: [
    [[0,0,0],[1,1,1],[0,1,0]],
    [[0,1,0],[1,1,0],[0,1,0]],
    [[0,1,0],[1,1,1],[0,0,0]],
    [[0,1,0],[0,1,1],[0,1,0]]
  ],
  L: [
    [[0,0,1],[1,1,1],[0,0,0]],
    [[0,1,0],[0,1,0],[0,1,1]],
    [[0,0,0],[1,1,1],[1,0,0]],
    [[1,1,0],[0,1,0],[0,1,0]]
  ],
  J: [
    [[1,0,0],[1,1,1],[0,0,0]],
    [[0,1,1],[0,1,0],[0,1,0]],
    [[0,0,0],[1,1,1],[0,0,1]],
    [[0,1,0],[0,1,0],[1,1,0]]
  ],
  S: [
    [[0,1,1],[1,1,0],[0,0,0]],
    [[0,1,0],[0,1,1],[0,0,1]]
  ],
  Z: [
    [[1,1,0],[0,1,1],[0,0,0]],
    [[0,0,1],[0,1,1],[0,1,0]]
  ]
};

const COLORS = ["#000000","#06b6d4","#f43f5e","#f59e0b","#60a5fa","#a78bfa","#f472b6","#34d399"];

function emptyBoard() {
  return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => 0));
}

function randomPiece() {
  const types = Object.keys(PIECES);
  const t = types[Math.floor(Math.random() * types.length)];
  const rotations = PIECES[t];
  const r = 0;
  return { type: t, rotations, rotation: r, x: Math.floor((COLS - rotations[r][0].length) / 2), y: -1 };
}

function rotateIndex(piece: any, dir = 1) {
  return (piece.rotation + dir + piece.rotations.length) % piece.rotations.length;
}

export function Tetris() {
  const [board, setBoard] = useState<Cell[][]>(() => emptyBoard());
  const [piece, setPiece] = useState<any>(() => randomPiece());
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const dropRef = useRef<number | null>(null);

  function collides(p: any, xOff = 0, yOff = 0, rotIndex = p.rotation) {
    const shape = p.rotations[rotIndex];
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const x = p.x + c + xOff;
        const y = p.y + r + yOff;
        if (x < 0 || x >= COLS || y >= ROWS) return true;
        if (y >= 0 && board[y][x]) return true;
      }
    }
    return false;
  }

  function mergePiece(p: any) {
    const newBoard = board.map(row => row.slice());
    const shape = p.rotations[p.rotation];
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const x = p.x + c;
        const y = p.y + r;
        if (y >= 0 && y < ROWS && x >= 0 && x < COLS) newBoard[y][x] = (Object.keys(PIECES).indexOf(p.type) + 1);
      }
    }
    setBoard(newBoard);
  }

  function clearLines(b: Cell[][]) {
    let lines = 0;
    const newBoard = b.filter(row => {
      if (row.every(cell => cell !== 0)) {
        lines++;
        return false;
      }
      return true;
    });
    while (newBoard.length < ROWS) newBoard.unshift(Array.from({ length: COLS }, () => 0));
    if (lines > 0) setScore(s => s + lines * 100);
    return newBoard;
  }

  function spawnNext() {
    const next = randomPiece();
    if (collides(next, 0, 0, next.rotation)) {
      setGameOver(true);
    }
    setPiece(next);
  }

  function drop() {
    if (gameOver) return;
    if (!collides(piece, 0, 1)) {
      setPiece((p: any) => ({ ...p, y: p.y + 1 }));
    } else {
      mergePiece(piece);
      setBoard(b => clearLines(b));
      spawnNext();
    }
  }

  useEffect(() => {
    // drop interval
    const id = setInterval(() => drop(), 600);
    dropRef.current = id as unknown as number;
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [piece, board, gameOver]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (gameOver) return;
      if (e.key === "ArrowLeft") {
        if (!collides(piece, -1, 0)) setPiece((p: any) => ({ ...p, x: p.x - 1 }));
      } else if (e.key === "ArrowRight") {
        if (!collides(piece, 1, 0)) setPiece((p: any) => ({ ...p, x: p.x + 1 }));
      } else if (e.key === "ArrowDown") {
        drop();
      } else if (e.key === "ArrowUp") {
        const ri = rotateIndex(piece, 1);
        if (!collides(piece, 0, 0, ri)) setPiece((p: any) => ({ ...p, rotation: ri }));
      } else if (e.code === "Space") {
        // hard drop
        let distance = 0;
        while (!collides(piece, 0, distance + 1)) distance++;
        setPiece((p: any) => ({ ...p, y: p.y + distance }));
        mergePiece({ ...piece, y: piece.y + distance });
        setBoard(b => clearLines(b));
        spawnNext();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [piece, board, gameOver]);

  // draw preview of current piece on a copy for rendering
  const display = board.map(row => row.slice());
  const shape = piece.rotations[piece.rotation];
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const x = piece.x + c;
      const y = piece.y + r;
      if (y >= 0 && y < ROWS && x >= 0 && x < COLS) display[y][x] = (Object.keys(PIECES).indexOf(piece.type) + 1);
    }
  }

  function reset() {
    setBoard(emptyBoard());
    setPiece(randomPiece());
    setScore(0);
    setGameOver(false);
  }

  return (
    <div className="tetris-root">
      <div className="tetris-wrap">
        <div className="tetris-board" role="grid">
          {display.map((row, r) => (
            <div className="tetris-row" key={r}>
              {row.map((cell, c) => (
                <div
                  className="tetris-cell"
                  key={c}
                  style={{ background: COLORS[cell] }}
                  data-empty={cell === 0}
                />
              ))}
            </div>
          ))}
        </div>
        <div className="tetris-sidebar">
          <div>Score: {score}</div>
          {gameOver && (
            <div className="tetris-gameover">
              Game Over
              <button onClick={reset}>Restart</button>
            </div>
          )}
          <div className="tetris-hint">Controls: ← → ↓ rotate: ↑  hard drop: Space</div>
        </div>
      </div>
    </div>
  );
}

export default Tetris;
