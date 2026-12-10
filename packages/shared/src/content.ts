/**
 * Starter catalog content for the pilot (JHS Maths, English and ICT).
 * Quiz questions and their keys are kept apart, exactly as in Firestore.
 */
import type { Lesson } from './models';
import type { Quiz, QuizKey } from './quiz';

export const CATALOG_LESSONS: Lesson[] = [
  {
    id: 'fractions-market',
    title: 'Fractions at the Market',
    subject: 'Maths',
    level: 'JHS1',
    minutes: 8,
    emoji: '🍊',
    blocks: [
      { type: 'heading', text: 'Sharing oranges fairly' },
      {
        type: 'text',
        text: 'Auntie Esi has 12 oranges. She sells ¼ of them in the morning. A fraction tells us how many equal parts we take from a whole: ¼ means 1 part out of 4 equal parts.',
      },
      { type: 'image', r2Key: 'catalog/fractions/oranges.png', alt: '12 oranges split into 4 equal groups of 3', emoji: '🍊🍊🍊 | 🍊🍊🍊 | 🍊🍊🍊 | 🍊🍊🍊' },
      { type: 'text', text: '12 oranges split into 4 equal groups gives 3 in each group. So ¼ of 12 is 3.' },
      {
        type: 'check',
        id: 'c1',
        prompt: 'What is ½ of 12 oranges?',
        options: ['3', '4', '6', '8'],
        answer: '6',
        explain: 'Split 12 into 2 equal groups: 6 in each.',
      },
      { type: 'heading', text: 'Adding fractions' },
      { type: 'text', text: 'If she sells ¼ in the morning and ¼ in the afternoon, she has sold ¼ + ¼ = 2/4, which is the same as ½.' },
      {
        type: 'check',
        id: 'c2',
        prompt: 'Which fraction is the same as 2/4?',
        options: ['1/4', '1/2', '3/4', '2/2'],
        answer: '1/2',
        explain: '2 out of 4 equal parts is half of the whole.',
      },
    ],
  },
  {
    id: 'parts-of-speech',
    title: 'Nouns, Verbs and Adjectives',
    subject: 'English',
    level: 'JHS1',
    minutes: 6,
    emoji: '📝',
    blocks: [
      { type: 'heading', text: 'Words have jobs' },
      { type: 'text', text: 'A noun names a person, place or thing (Kofi, Kumasi, drum). A verb shows an action (run, sing, cook). An adjective describes a noun (tall, bright, sweet).' },
      { type: 'text', text: '"The happy girl played the loud drum." Girl and drum are nouns, played is a verb, happy and loud are adjectives.' },
      {
        type: 'check',
        id: 'c1',
        prompt: 'In "Ama cooked tasty jollof", which word is the verb?',
        options: ['Ama', 'cooked', 'tasty', 'jollof'],
        answer: 'cooked',
        explain: 'Cooked is the action Ama did.',
      },
    ],
  },
  {
    id: 'what-is-algorithm',
    title: 'What is an Algorithm?',
    subject: 'ICT',
    level: 'JHS2',
    minutes: 7,
    emoji: '🤖',
    blocks: [
      { type: 'heading', text: 'Step-by-step instructions' },
      { type: 'text', text: 'An algorithm is a list of clear steps that solves a problem. Making waakye, tying your shoes and finding a word in a dictionary all follow algorithms.' },
      { type: 'video', url: 'https://www.youtube.com/results?search_query=what+is+an+algorithm+for+kids', title: 'Watch: algorithms explained' },
      {
        type: 'check',
        id: 'c1',
        prompt: 'Which of these is an algorithm?',
        options: ['A photo of rice', 'A recipe for jollof', 'The colour blue', 'A song title'],
        answer: 'A recipe for jollof',
        explain: 'A recipe is a list of ordered steps: an algorithm.',
      },
    ],
  },
  {
    id: 'profit-and-loss',
    title: 'Profit and Loss',
    subject: 'Business',
    level: 'JHS2',
    minutes: 9,
    emoji: '💰',
    blocks: [
      { type: 'heading', text: 'Did my business make money?' },
      { type: 'text', text: 'Profit = money in (revenue) − money out (costs). If Yaw buys 10 crates of tomatoes for 40 coins and sells them for 65 coins, his profit is 25 coins.' },
      {
        type: 'check',
        id: 'c1',
        prompt: 'Revenue is 50 coins and costs are 62 coins. What happened?',
        options: ['Profit of 12', 'Loss of 12', 'Broke even', 'Profit of 112'],
        answer: 'Loss of 12',
        explain: 'Costs were higher than revenue by 12 coins, so it is a loss.',
      },
    ],
  },
];

export const CATALOG_QUIZ: Quiz = {
  id: 'jhs1-maths-mix',
  title: 'JHS1 Maths Mix',
  subject: 'Maths',
  level: 'JHS1',
  emoji: '🧮',
  mode: 'exam',
  timeLimit: 300,
  questions: [
    { id: 'q1', type: 'single', prompt: 'What is ¾ of 20?', options: ['5', '10', '15', '16'], points: 1 },
    { id: 'q2', type: 'number', prompt: 'Kwame buys 3 pens at 2.50 cedis each. How many cedis does he spend?', points: 1 },
    { id: 'q3', type: 'trueFalse', prompt: '0.5 is the same as ½.', options: ['True', 'False'], points: 1 },
    { id: 'q4', type: 'single', prompt: 'Which number is prime?', options: ['9', '15', '17', '21'], points: 1 },
    { id: 'q5', type: 'multi', prompt: 'Select ALL the even numbers.', options: ['12', '7', '30', '45', '8'], points: 2 },
    { id: 'q6', type: 'number', prompt: 'What is 144 ÷ 12?', points: 1 },
    { id: 'q7', type: 'short', prompt: 'What do we call a shape with 6 sides?', points: 1 },
    { id: 'q8', type: 'single', prompt: 'Round 47 to the nearest ten.', options: ['40', '45', '50', '47'], points: 1 },
    { id: 'q9', type: 'number', prompt: 'A trader buys a crate for 40 coins and sells it for 55. What is the profit?', points: 1 },
    { id: 'q10', type: 'single', prompt: 'What is 25% as a fraction?', options: ['1/2', '1/4', '1/5', '2/5'], points: 1 },
  ],
};

export const CATALOG_QUIZ_KEYS: Record<string, QuizKey> = {
  q1: { answer: '15', explain: '20 ÷ 4 = 5, and 3 × 5 = 15.' },
  q2: { answer: 7.5, tolerance: 0.001, explain: '3 × 2.50 = 7.50 cedis.' },
  q3: { answer: 'True', explain: '0.5 means 5 tenths, which is one half.' },
  q4: { answer: '17', explain: '17 can only be divided by 1 and itself.' },
  q5: { answer: ['12', '30', '8'], explain: 'Even numbers divide by 2 exactly: 12, 30 and 8.' },
  q6: { answer: 12, explain: '12 × 12 = 144.' },
  q7: { answer: 'hexagon', accept: ['a hexagon'], explain: 'Hex means six: a hexagon.' },
  q8: { answer: '50', explain: '47 is closer to 50 than to 40.' },
  q9: { answer: 15, explain: '55 − 40 = 15 coins profit.' },
  q10: { answer: '1/4', explain: '25 out of 100 simplifies to 1 out of 4.' },
};
