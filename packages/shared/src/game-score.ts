import { scoreMathRace, scoreTypingNinja, scoreWordHunter, type GameId, type HuntMove, type MathMove, type TypingMove } from './games';
import { scoreDrum, scoreOdd, scorePattern, scoreSudoku, type ChoiceMove, type DrumMove, type SudokuMove } from './games-brain';
import { scoreMemory, scorePizza, scoreRobot, scoreWordBuilder, type MemoryMove, type PizzaMove, type RobotMove, type WordMove } from './games-more';

/** Replay a game's moves on the server and work out the score. Throws GameRejected on cheating. */
export function scoreGame(gameId: GameId, seed: string, level: number, moves: unknown[]): { score: number; correct: number; answered: number } {
  switch (gameId) {
    case 'math-race':
      return scoreMathRace(seed, level, moves as MathMove[]);
    case 'typing-ninja':
      return scoreTypingNinja(seed, level, moves as TypingMove[]);
    case 'word-hunter':
      return scoreWordHunter(seed, level, moves as HuntMove[]);
    case 'pizza-fractions':
      return scorePizza(seed, level, moves as PizzaMove[]);
    case 'word-builder':
      return scoreWordBuilder(seed, level, moves as WordMove[]);
    case 'robot-coder':
      return scoreRobot(seed, level, moves as RobotMove[]);
    case 'memory-match':
      return scoreMemory(seed, level, moves as MemoryMove[]);
    case 'pattern-power':
      return scorePattern(seed, level, moves as ChoiceMove[]);
    case 'drum-echo':
      return scoreDrum(seed, level, moves as DrumMove[]);
    case 'odd-one-out':
      return scoreOdd(seed, level, moves as ChoiceMove[]);
    case 'mini-sudoku':
      return scoreSudoku(seed, level, moves as SudokuMove[]);
  }
}
