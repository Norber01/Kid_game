'use client';

/**
 * Game builder blocks (Google Blockly). Blocks describe a catching game as
 * JSON data; the sandboxed runtime interprets it. No learner writes code that
 * runs on FuNPath's own origin.
 */
import { useEffect, useRef } from 'react';

export interface GameProgram {
  background: string;
  player: string;
  playerSpeed: number;
  lives: number;
  timer: number;
  winScore: number;
  message: string;
  spawns: { emoji: string; every: number; speed: number; effect: 'score' | 'life'; amount: number }[];
}

const BACKGROUNDS: [string, string][] = [
  ['☁️ sky blue', '#BDE7FF'],
  ['🌿 grass green', '#C8F2C2'],
  ['🌅 sunset orange', '#FFD3A8'],
  ['🌙 night navy', '#1E2B66'],
  ['🌸 candy pink', '#FFD6E8'],
  ['🏜️ desert sand', '#F6E3B4'],
];
const PLAYERS = ['🧺', '🥷', '🐢', '🚀', '🦁', '🐸', '🛒', '🤖'].map((e) => [e, e] as [string, string]);
const ITEMS = ['🥭', '🍌', '🍊', '⭐', '💎', '🪙', '🪨', '💣', '🌧️', '🍅', '⚽', '📚'].map((e) => [e, e] as [string, string]);

const BLOCKS = [
  {
    type: 'fp_game',
    message0: '🎮 Make a catching game',
    message1: 'background %1',
    args1: [{ type: 'field_dropdown', name: 'BG', options: BACKGROUNDS }],
    message2: 'player %1 speed %2',
    args2: [
      { type: 'field_dropdown', name: 'PLAYER', options: PLAYERS },
      { type: 'field_number', name: 'SPEED', value: 6, min: 1, max: 12 },
    ],
    message3: 'lives %1 time %2 seconds',
    args3: [
      { type: 'field_number', name: 'LIVES', value: 3, min: 1, max: 9 },
      { type: 'field_number', name: 'TIMER', value: 45, min: 10, max: 120 },
    ],
    message4: 'win at %1 points',
    args4: [{ type: 'field_number', name: 'WIN', value: 20, min: 1, max: 999 }],
    message5: 'when the game starts %1',
    args5: [{ type: 'input_statement', name: 'START', check: 'fp_start' }],
    message6: 'falling things %1',
    args6: [{ type: 'input_statement', name: 'ITEMS', check: 'fp_drop' }],
    colour: '#142050',
    tooltip: 'Every catching game starts with this block.',
  },
  {
    type: 'fp_drop',
    message0: 'drop %1 every %2 seconds at speed %3',
    args0: [
      { type: 'field_dropdown', name: 'EMOJI', options: ITEMS },
      { type: 'field_number', name: 'EVERY', value: 1, min: 0.3, max: 10, precision: 0.1 },
      { type: 'field_number', name: 'SPEED', value: 3, min: 1, max: 10 },
    ],
    message1: 'when caught %1 by %2',
    args1: [
      { type: 'field_dropdown', name: 'EFFECT', options: [['⭐ change score', 'score'], ['❤️ change lives', 'life']] },
      { type: 'field_number', name: 'AMOUNT', value: 1, min: -10, max: 10 },
    ],
    previousStatement: 'fp_drop',
    nextStatement: 'fp_drop',
    colour: '#FF7A1A',
    tooltip: 'Things fall from the top. Catch the good ones!',
  },
  {
    type: 'fp_say',
    message0: 'say %1',
    args0: [{ type: 'field_input', name: 'TEXT', text: 'Catch the mangoes!' }],
    previousStatement: 'fp_start',
    nextStatement: 'fp_start',
    colour: '#14B8A6',
  },
];

const TOOLBOX = {
  kind: 'flyoutToolbox',
  contents: [
    { kind: 'label', text: 'Drag blocks into your game →' },
    { kind: 'block', type: 'fp_game' },
    { kind: 'block', type: 'fp_say' },
    { kind: 'block', type: 'fp_drop', fields: { EMOJI: '🥭', EVERY: 1, SPEED: 3, EFFECT: 'score', AMOUNT: 1 } },
    { kind: 'block', type: 'fp_drop', fields: { EMOJI: '💎', EVERY: 3, SPEED: 5, EFFECT: 'score', AMOUNT: 5 } },
    { kind: 'block', type: 'fp_drop', fields: { EMOJI: '💣', EVERY: 2, SPEED: 4, EFFECT: 'life', AMOUNT: -1 } },
  ],
};

export const STARTER_WORKSPACE = {
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: 'fp_game',
        x: 30,
        y: 30,
        fields: { BG: '#BDE7FF', PLAYER: '🧺', SPEED: 6, LIVES: 3, TIMER: 45, WIN: 20 },
        inputs: {
          START: { block: { type: 'fp_say', fields: { TEXT: 'Catch the mangoes, dodge the stones!' } } },
          ITEMS: {
            block: {
              type: 'fp_drop',
              fields: { EMOJI: '🥭', EVERY: 1, SPEED: 3, EFFECT: 'score', AMOUNT: 1 },
              next: { block: { type: 'fp_drop', fields: { EMOJI: '🪨', EVERY: 2, SPEED: 4, EFFECT: 'life', AMOUNT: -1 } } },
            },
          },
        },
      },
    ],
  },
};

type BlocklyNS = typeof import('blockly');
type Block = import('blockly').Block;

function toProgram(ws: import('blockly').Workspace): GameProgram | null {
  const game = ws.getTopBlocks(false).find((b) => b.type === 'fp_game');
  if (!game) return null;
  const num = (b: Block, f: string) => Number(b.getFieldValue(f));
  const spawns: GameProgram['spawns'] = [];
  for (let b = game.getInputTargetBlock('ITEMS'); b; b = b.getNextBlock()) {
    if (b.type === 'fp_drop' && b.isEnabled()) {
      spawns.push({ emoji: b.getFieldValue('EMOJI'), every: num(b, 'EVERY'), speed: num(b, 'SPEED'), effect: b.getFieldValue('EFFECT'), amount: num(b, 'AMOUNT') });
    }
  }
  let message = '';
  for (let b = game.getInputTargetBlock('START'); b; b = b.getNextBlock()) if (b.type === 'fp_say') message = b.getFieldValue('TEXT');
  return {
    background: game.getFieldValue('BG'),
    player: game.getFieldValue('PLAYER'),
    playerSpeed: num(game, 'SPEED'),
    lives: num(game, 'LIVES'),
    timer: num(game, 'TIMER'),
    winScore: num(game, 'WIN'),
    message,
    spawns,
  };
}

export function BlockEditor({ initial, onChange }: { initial: object | null; onChange: (workspace: object, program: GameProgram | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onChange);
  cb.current = onChange;

  useEffect(() => {
    let ws: import('blockly').WorkspaceSvg | null = null;
    let disposed = false;
    import('blockly').then((Blockly: BlocklyNS) => {
      if (disposed || !ref.current) return;
      if (!Blockly.Blocks['fp_game']) Blockly.common.defineBlocksWithJsonArray(BLOCKS);
      const theme = Blockly.Theme.defineTheme('funpath', {
        name: 'funpath',
        base: Blockly.Themes.Classic,
        componentStyles: { workspaceBackgroundColour: '#FDF6EC', flyoutBackgroundColour: '#FFF3CF', flyoutOpacity: 1, toolboxBackgroundColour: '#FFF3CF' },
        fontStyle: { family: 'Nunito, system-ui, sans-serif', weight: 'bold', size: 12 },
      });
      ws = Blockly.inject(ref.current, {
        toolbox: TOOLBOX,
        theme,
        renderer: 'zelos',
        media: '/blockly-media/',
        trashcan: true,
        zoom: { controls: true, startScale: 0.62 },
        move: { scrollbars: true, drag: true, wheel: true },
        grid: { spacing: 24, length: 2, colour: '#ece3d3', snap: true },
      });
      Blockly.serialization.workspaces.load((initial as object) ?? STARTER_WORKSPACE, ws);
      const emit = () => ws && cb.current(Blockly.serialization.workspaces.save(ws), toProgram(ws));
      emit();
      ws.addChangeListener((e) => {
        if (!e.isUiEvent) emit();
      });
    });
    return () => {
      disposed = true;
      ws?.dispose();
    };
    // Mount once per project.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={ref} className="h-[460px] w-full overflow-hidden rounded-[22px] border-2 border-ink" />;
}

/** Runs a program inside the sandbox iframe (separate origin in production, opaque origin always). */
export function GamePreview({ program, className = '' }: { program: unknown; className?: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const origin = process.env.NEXT_PUBLIC_SANDBOX_ORIGIN || '';
  const src = `${origin}/sandbox/game.html`;
  useEffect(() => {
    const send = () => frame.current?.contentWindow?.postMessage({ type: 'funpath:load', program }, '*');
    send();
    const onMsg = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && e.data?.type === 'funpath:ready') send();
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [program]);
  return (
    <iframe
      ref={frame}
      src={src}
      title="Game preview"
      sandbox="allow-scripts"
      className={`aspect-[4/3] w-full rounded-[22px] border-2 border-ink bg-ink ${className}`}
    />
  );
}
