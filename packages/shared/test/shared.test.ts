import { describe, expect, it } from 'vitest';
import {
  CATALOG_LESSONS,
  CATALOG_QUIZ,
  CATALOG_QUIZZES,
  CATALOG_QUIZ_KEYS,
  GameRejected,
  GradingError,
  can,
  capXp,
  creatableRoles,
  gradeQuiz,
  levelFor,
  makeJoinCode,
  mathRaceProblems,
  scoreMathRace,
  scoreTypingNinja,
  scoreWordHunter,
  typingWords,
  wordHunterGrid,
  type MathMove,
} from '../src';

describe('roles', () => {
  it('follows the capability matrix', () => {
    expect(can('student', 'joinClassWithCode')).toBe(true);
    expect(can('student', 'createContent')).toBe(false);
    expect(can('superAdmin', 'createContent')).toBe(false);
    expect(can('orgAdmin', 'compareCentres')).toBe(true);
    expect(can('centreAdmin', 'compareCentres')).toBe(false);
  });
  it('only creates accounts downwards', () => {
    expect(creatableRoles('teacher')).toEqual(['student']);
    expect(creatableRoles('student')).toEqual([]);
  });
  it('makes join codes without look-alike characters', () => {
    for (let i = 0; i < 50; i++) expect(makeJoinCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });
});

describe('M4 done-when: a 10-question timed quiz graded on the server', () => {
  const perfect = { q1: '15', q2: '7.50', q3: 'True', q4: '17', q5: ['8', '12', '30'], q6: 12, q7: ' Hexagon ', q8: '50', q9: 15, q10: '1/4' };

  it('grades a perfect paper', () => {
    const r = gradeQuiz(CATALOG_QUIZ, CATALOG_QUIZ_KEYS, perfect, { startedAt: 0, submittedAt: 120_000 });
    expect(r.percent).toBe(100);
    expect(r.questions).toHaveLength(10);
  });

  it('gives no marks for partial multi-select', () => {
    const r = gradeQuiz(CATALOG_QUIZ, CATALOG_QUIZ_KEYS, { ...perfect, q5: ['8', '12'] });
    expect(r.questions.find((q) => q.id === 'q5')!.correct).toBe(false);
  });

  it('rejects a tampered submission with invented questions', () => {
    expect(() => gradeQuiz(CATALOG_QUIZ, CATALOG_QUIZ_KEYS, { ...perfect, score: '100' })).toThrow(GradingError);
  });

  it('scores a late submission as zero', () => {
    const r = gradeQuiz(CATALOG_QUIZ, CATALOG_QUIZ_KEYS, perfect, { startedAt: 0, submittedAt: 400_000 });
    expect(r.late).toBe(true);
    expect(r.score).toBe(0);
  });
});

describe('XP', () => {
  it('caps daily XP', () => {
    expect(capXp('game', 80, 30)).toBe(10);
    expect(capXp('game', 90, 30)).toBe(0);
  });
  it('computes levels', () => {
    expect(levelFor(0).level).toBe(1);
    expect(levelFor(50).level).toBe(2);
    expect(levelFor(199).level).toBe(2);
    expect(levelFor(200).level).toBe(3);
  });
});

describe('Game Zone: server-validated scores', () => {
  it('scores honest Math Race moves', () => {
    const problems = mathRaceProblems('s1', 3);
    const moves: MathMove[] = problems.slice(0, 10).map((p, i) => ({ i, value: p.answer, t: (i + 1) * 1500 }));
    const r = scoreMathRace('s1', 3, moves);
    expect(r.correct).toBe(10);
    expect(r.score).toBeGreaterThan(100);
  });

  it('rejects inhumanly fast answers', () => {
    const problems = mathRaceProblems('s1', 3);
    const bot: MathMove[] = problems.map((p, i) => ({ i, value: p.answer, t: (i + 1) * 50 }));
    expect(() => scoreMathRace('s1', 3, bot)).toThrow(GameRejected);
  });

  it('scores Typing Ninja and rejects a bot', () => {
    const words = typingWords('s2', 2);
    const ok = words.slice(0, 5).map((w, i) => ({ i, typed: w, t: (i + 1) * 2000 }));
    expect(scoreTypingNinja('s2', 2, ok).correct).toBe(5);
    const bot = words.map((w, i) => ({ i, typed: w, t: (i + 1) * 10 }));
    expect(() => scoreTypingNinja('s2', 2, bot)).toThrow(GameRejected);
  });

  it('builds a solvable word grid and checks found words', () => {
    const grid = wordHunterGrid('s3', 2);
    expect(grid.words.length).toBeGreaterThanOrEqual(5);
    // Locate the first word by brute force, as a learner would.
    const word = grid.words[0]!;
    let cells: [number, number][] | null = null;
    const dirs = [[0, 1], [1, 0], [1, 1], [-1, 1]];
    for (let r = 0; r < grid.size && !cells; r++)
      for (let c = 0; c < grid.size && !cells; c++)
        for (const [dr, dc] of dirs) {
          const path = [...word].map((_, k) => [r + dr! * k, c + dc! * k] as [number, number]);
          if (path.map(([a, b]) => grid.letters[a]?.[b]).join('') === word) {
            cells = path;
            break;
          }
        }
    expect(cells).not.toBeNull();
    const r = scoreWordHunter('s3', 2, [{ cells: cells!, t: 3000 }]);
    expect(r.correct).toBe(1);
    expect(() => scoreWordHunter('s3', 2, [{ cells: [[0, 0], [2, 3]], t: 3000 }])).toThrow(GameRejected);
  });
});



describe('catalog content', () => {
  it('has many lessons and quizzes', () => {
    expect(CATALOG_LESSONS.length).toBeGreaterThanOrEqual(15);
    expect(CATALOG_QUIZZES.length).toBeGreaterThanOrEqual(12);
  });
  it('gives every class from KG1 to SHS3 at least 6 lessons, one per subject it needs', () => {
    const levels = ['KG1', 'KG2', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'JHS1', 'JHS2', 'JHS3', 'SHS1', 'SHS2', 'SHS3'];
    for (const lv of levels) {
      const ls = CATALOG_LESSONS.filter((l) => l.level === lv);
      expect(ls.length, lv).toBeGreaterThanOrEqual(6);
      const subjects = new Set(ls.map((l) => l.subject));
      const need = ['Maths', 'English', 'Science', 'ICT', 'Creative Arts', ...(lv.startsWith('P') && Number(lv[1]) >= 4 || lv.startsWith('JHS') || lv.startsWith('SHS') ? ['Business'] : [])];
      for (const sub of need) expect(subjects.has(sub as never), `${lv} ${sub}`).toBe(true);
    }
  });
  it('gives P4–P6 curriculum lessons in Our World Our People, History and RME', () => {
    for (const lv of ['P4', 'P5', 'P6']) {
      const subjects = new Set(CATALOG_LESSONS.filter((l) => l.level === lv).map((l) => l.subject));
      for (const sub of ['Our World Our People', 'History', 'RME']) expect(subjects.has(sub as never), `${lv} ${sub}`).toBe(true);
      expect(CATALOG_LESSONS.filter((l) => l.level === lv).length, lv).toBeGreaterThanOrEqual(15);
    }
  });
  it('every quiz is answerable: grading its own keys scores 100%', () => {
    for (const { quiz, keys } of CATALOG_QUIZZES) {
      const answers = Object.fromEntries(quiz.questions.map((q) => [q.id, keys[q.id]!.answer]));
      const r = gradeQuiz(quiz, keys, answers);
      expect(r.percent, quiz.id).toBe(100);
      for (const q of quiz.questions) {
        if (q.options && q.type !== 'multi') expect(q.options, `${quiz.id}/${q.id}`).toContain(keys[q.id]!.answer);
      }
    }
  });
  it('every lesson activity is consistent', () => {
    const ids = new Set<string>();
    for (const l of CATALOG_LESSONS) {
      expect(ids.has(l.id)).toBe(false);
      ids.add(l.id);
      for (const b of l.blocks) {
        if (b.type === 'check') expect(b.options).toContain(b.answer);
        if (b.type === 'match') expect(new Set(b.pairs.map((p) => p[1])).size).toBe(b.pairs.length);
        if (b.type === 'flashcards') expect(new Set(b.cards.map((c) => c.back)).size, l.id).toBe(b.cards.length);
        if (b.type === 'order') expect(new Set(b.items).size, l.id).toBe(b.items.length);
      }
    }
  });
});

describe('sign-in codes and usernames', () => {
  it('makes readable codes and forgives typing', async () => {
    const { makeLoginCode, normalizeCode, usernameFrom, normalizeUsername } = await import('../src');
    const { createRng } = await import('@funpath/sim');
    const code = makeLoginCode('The Sunrise Learning Hub', createRng('c'));
    expect(code).toMatch(/^SUNRISE-[A-HJ-NP-Z2-9]{6}$/);
    expect(normalizeCode(code.toLowerCase().replace('-', ' '))).toBe(normalizeCode(code));
    expect(usernameFrom('Kofi Mensah')).toBe('kofi');
    expect(usernameFrom('Mrs. Owusu')).toBe('mrsowusu');
    expect(usernameFrom('Àkosua')).toBe('akosua');
    expect(normalizeUsername(' Mrs. Owusu ')).toBe('mrsowusu');
  });
});

describe('lessons in stages', () => {
  it('splits every lesson into screens and builds a game from it', async () => {
    const { CATALOG_LESSONS, lessonSteps, lessonGameQuestions, lessonPath, lessonGameStars } = await import('../src');
    for (const l of CATALOG_LESSONS) {
      const steps = lessonSteps(l);
      expect(steps.length).toBeGreaterThan(1);
      // Every activity is on its own screen; nothing is lost.
      expect(steps.filter((s) => s.kind === 'activity').length).toBe(l.blocks.filter((b) => !['heading', 'text', 'image', 'video', 'tip'].includes(b.type)).length);
      const qs = lessonGameQuestions(l);
      expect(qs.length, l.id).toBeGreaterThanOrEqual(3);
      for (const q of qs) {
        expect(q.options).toContain(q.answer);
        expect(new Set(q.options).size).toBe(q.options.length);
      }
      expect(lessonGameQuestions(l)).toEqual(qs);
    }
    const p4 = lessonPath('P4');
    expect(p4.main.every((l) => l.level === 'P4')).toBe(true);
    expect(p4.main.length + p4.extra.length).toBeGreaterThanOrEqual(6);
    expect(lessonPath('SHS1').main.length).toBeGreaterThanOrEqual(6);
    expect(lessonPath('Adult').extra.length).toBeGreaterThan(0);
    // Subjects take turns: the first lessons of a long path are all different subjects.
    const first = lessonPath('P5').main.slice(0, 6).map((l) => l.subject);
    expect(new Set(first).size).toBe(6);
    expect(lessonGameStars(9, 10)).toBe(3);
    expect(lessonGameStars(6, 10)).toBe(2);
    expect(lessonGameStars(1, 10)).toBe(1);
  });
});

describe('fun layer', () => {
  it('grows the pet with XP and only lets it wear what is unlocked', async () => {
    const { petStage, checkPet, funStats } = await import('../src');
    expect(petStage(0).name).toBe('Baby');
    expect(petStage(450).name).toBe('Big');
    expect(petStage(5000).next).toBeNull();
    const fresh = funStats({ xp: 0, lessonsDone: [], streak: { days: 0 }, badges: [] });
    expect(checkPet({ kind: 'goat', name: 'Bobo', wear: [] }, fresh)).toBeNull();
    expect(checkPet({ kind: 'goat', name: 'Bobo', wear: ['crown'] }, fresh)).toMatch(/locked/);
    expect(checkPet({ kind: 'goat', name: '', wear: [] }, fresh)).toMatch(/name/);
    const rich = funStats({ xp: 2000, lessonsDone: Array.from({ length: 12 }, (_, i) => `l${i}`), streak: { days: 9 }, badges: ['a', 'b', 'c'], daily: { count: 8 } });
    expect(checkPet({ kind: 'chick', name: 'Ama', wear: ['crown', 'kente', 'shades'] }, rich)).toBeNull();
    expect(checkPet({ kind: 'chick', name: 'Ama', wear: ['crown', 'cap'] }, rich)).toMatch(/One item per place/);
  });

  it('makes the same five daily questions for a class each day, and a fixed wheel stop', async () => {
    const { dailyQuestions, spinWheel, STICKERS, GHANA_LEVELS } = await import('../src');
    for (const lv of GHANA_LEVELS) {
      const qs = dailyQuestions(lv, '2026-12-12');
      expect(qs, lv).toHaveLength(5);
      for (const q of qs) expect(q.options).toContain(q.answer);
      expect(dailyQuestions(lv, '2026-12-12')).toEqual(qs);
    }
    expect(spinWheel('kofi', '2026-12-12', [])).toEqual(spinWheel('kofi', '2026-12-12', []));
    const full = spinWheel('kofi', '2026-12-12', [...STICKERS]);
    expect(full.sticker).toBeNull();
    expect(full.xp).toBeGreaterThan(0);
  });

  it('gives a certificate only when every lesson of a subject at a level is done', async () => {
    const { certificatesFor, CATALOG_LESSONS } = await import('../src');
    const p1Maths = CATALOG_LESSONS.filter((l) => l.level === 'P1' && l.subject === 'Maths').map((l) => l.id);
    expect(p1Maths.length).toBeGreaterThanOrEqual(2);
    expect(certificatesFor(p1Maths.slice(1))).toEqual([]);
    expect(certificatesFor(p1Maths)).toEqual([{ id: 'p1-maths', level: 'P1', subject: 'Maths', lessons: p1Maths.length }]);
    const jhs1 = CATALOG_LESSONS.filter((l) => l.level === 'JHS1').map((l) => l.id);
    expect(certificatesFor(jhs1).map((c) => c.id).sort()).toEqual(['jhs1-all', 'jhs1-business']);
  });

  it('tells a story in at least eight classes', async () => {
    const { CATALOG_LESSONS } = await import('../src');
    const stories = CATALOG_LESSONS.filter((l) => l.story);
    expect(new Set(stories.map((l) => l.level)).size).toBeGreaterThanOrEqual(8);
  });
});
