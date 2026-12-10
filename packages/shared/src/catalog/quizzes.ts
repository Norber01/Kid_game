/**
 * Starter quiz bank. Each quiz is written as question + key pairs here, then
 * split: questions go to orgs/{o}/quizzes/{id}, keys to the staff-only
 * orgs/{o}/quizzes/{id}/keys/answers document.
 */
import type { Quiz, QuizKey, QuizQuestion } from '../quiz';

type Item = [Omit<QuizQuestion, 'id' | 'points'> & { points?: number }, QuizKey];

const S = (prompt: string, options: string[], answer: string, explain: string): Item => [{ type: 'single', prompt, options }, { answer, explain }];
const T = (prompt: string, truth: boolean, explain: string): Item => [{ type: 'trueFalse', prompt, options: ['True', 'False'] }, { answer: truth ? 'True' : 'False', explain }];
const N = (prompt: string, answer: number, explain: string, tolerance = 0.001): Item => [{ type: 'number', prompt }, { answer, explain, tolerance }];
const M = (prompt: string, options: string[], answer: string[], explain: string): Item => [{ type: 'multi', prompt, options, points: 2 }, { answer, explain }];
const W = (prompt: string, answer: string, accept: string[], explain: string): Item => [{ type: 'short', prompt }, { answer, accept, explain }];

interface QuizDef {
  id: string;
  title: string;
  subject: string;
  level: string;
  emoji: string;
  mode: 'practice' | 'exam';
  timeLimit: number;
  items: Item[];
}

const DEFS: QuizDef[] = [
  {
    id: 'jhs1-maths-mix', title: 'JHS1 Maths Mix', subject: 'Maths', level: 'JHS1', emoji: '🧮', mode: 'exam', timeLimit: 300,
    items: [
      S('What is ¾ of 20?', ['5', '10', '15', '16'], '15', '20 ÷ 4 = 5, and 3 × 5 = 15.'),
      N('Kwame buys 3 pens at 2.50 cedis each. How many cedis does he spend?', 7.5, '3 × 2.50 = 7.50 cedis.'),
      T('0.5 is the same as ½.', true, '0.5 means 5 tenths, which is one half.'),
      S('Which number is prime?', ['9', '15', '17', '21'], '17', '17 can only be divided by 1 and itself.'),
      M('Select ALL the even numbers.', ['12', '7', '30', '45', '8'], ['12', '30', '8'], 'Even numbers divide by 2 exactly: 12, 30 and 8.'),
      N('What is 144 ÷ 12?', 12, '12 × 12 = 144.'),
      W('What do we call a shape with 6 sides?', 'hexagon', ['a hexagon'], 'Hex means six: a hexagon.'),
      S('Round 47 to the nearest ten.', ['40', '45', '50', '47'], '50', '47 is closer to 50 than to 40.'),
      N('A trader buys a crate for 40 coins and sells it for 55. What is the profit?', 15, '55 − 40 = 15 coins profit.'),
      S('What is 25% as a fraction?', ['1/2', '1/4', '1/5', '2/5'], '1/4', '25 out of 100 simplifies to 1 out of 4.'),
    ],
  },
  {
    id: 'times-tables-blitz', title: 'Times Tables Blitz', subject: 'Maths', level: 'P4', emoji: '⚡', mode: 'practice', timeLimit: 120,
    items: [
      N('6 × 7 = ?', 42, '6 × 7 = 42.'),
      N('8 × 4 = ?', 32, '8 × 4 = 32.'),
      N('9 × 9 = ?', 81, '9 × 9 = 81.'),
      N('12 × 3 = ?', 36, '12 × 3 = 36.'),
      N('7 × 8 = ?', 56, '7 × 8 = 56.'),
      N('5 × 11 = ?', 55, '5 × 11 = 55.'),
      N('4 × 9 = ?', 36, '4 × 9 = 36.'),
      N('6 × 6 = ?', 36, '6 × 6 = 36.'),
      S('Which sum equals 24?', ['5 × 5', '6 × 4', '7 × 3', '9 × 2'], '6 × 4', '6 × 4 = 24.'),
      T('3 × 8 is the same as 8 × 3.', true, 'You can multiply in any order.'),
    ],
  },
  {
    id: 'fractions-fun', title: 'Fractions Fun', subject: 'Maths', level: 'P6', emoji: '🍕', mode: 'practice', timeLimit: 240,
    items: [
      S('A pizza is cut into 8 slices. You eat 3. What fraction did you eat?', ['3/5', '3/8', '5/8', '8/3'], '3/8', '3 slices out of 8.'),
      S('Which is bigger?', ['1/3', '1/4', '1/5', '1/6'], '1/3', 'With the same top number, fewer parts means bigger pieces.'),
      T('2/4 and 1/2 are equal.', true, 'Both are one half.'),
      S('1/4 + 2/4 = ?', ['3/8', '3/4', '2/4', '1/2'], '3/4', 'Add the tops, keep the bottom.'),
      N('What is 1/5 of 35?', 7, '35 ÷ 5 = 7.'),
      S('Simplify 6/9.', ['2/3', '3/6', '1/3', '6/9'], '2/3', 'Divide top and bottom by 3.'),
      S('What is 0.25 as a fraction?', ['1/2', '1/4', '2/5', '1/25'], '1/4', '0.25 = 25/100 = 1/4.'),
      M('Select ALL fractions equal to ½.', ['2/4', '3/6', '4/6', '5/10'], ['2/4', '3/6', '5/10'], 'Each is half of its whole.'),
    ],
  },
  {
    id: 'money-maths', title: 'Market Money Maths', subject: 'Maths', level: 'JHS2', emoji: '💵', mode: 'practice', timeLimit: 300,
    items: [
      N('Ama buys 4 kg of rice at 12 cedis per kg. How much does she pay?', 48, '4 × 12 = 48 cedis.'),
      N('You pay with a 50-cedi note for a 37-cedi item. How much change?', 13, '50 − 37 = 13.'),
      N('What is 10% of 80 cedis?', 8, '80 ÷ 10 = 8.'),
      N('A 60-cedi bag is 25% off. What is the new price?', 45, '25% of 60 is 15, so 60 − 15 = 45.'),
      S('Which is the better deal for eggs?', ['6 for 9 cedis', '10 for 14 cedis'], '10 for 14 cedis', '1.40 per egg beats 1.50 per egg.'),
      N('Kofi earns 15 cedis a day for 6 days. How much in total?', 90, '15 × 6 = 90.'),
      T('If costs are higher than revenue, a business makes a loss.', true, 'Profit = revenue − costs, so it becomes negative.'),
      N('Three friends share 75 cedis equally. How much each?', 25, '75 ÷ 3 = 25.'),
    ],
  },
  {
    id: 'grammar-gym', title: 'Grammar Gym', subject: 'English', level: 'JHS1', emoji: '🏋️', mode: 'practice', timeLimit: 240,
    items: [
      S('Which word is a noun?', ['quickly', 'happy', 'Kumasi', 'run'], 'Kumasi', 'Kumasi names a place.'),
      S('Which word is an adjective?', ['bright', 'sing', 'slowly', 'they'], 'bright', 'Bright describes a noun.'),
      S('Choose the correct verb: "She ___ to school every day."', ['go', 'goes', 'going', 'gone'], 'goes', 'She takes "goes" in the present tense.'),
      S('What is the plural of "child"?', ['childs', 'childes', 'children', 'childrens'], 'children', 'Child is irregular: children.'),
      W('Write the past tense of "eat".', 'ate', [], 'Eat → ate.'),
      S('Which sentence is correct?', ['Me and Kofi went home.', 'Kofi and I went home.', 'Kofi and me goes home.', 'I and Kofi gone home.'], 'Kofi and I went home.', 'Use "I" as the subject.'),
      M('Select ALL the verbs.', ['dance', 'table', 'write', 'green', 'jump'], ['dance', 'write', 'jump'], 'Verbs are action words.'),
      S('What is the opposite of "ancient"?', ['old', 'modern', 'large', 'quiet'], 'modern', 'Ancient means very old; modern means new.'),
      T('"Their", "there" and "they\'re" all mean the same thing.', false, 'Their = belongs to them; there = a place; they\'re = they are.'),
    ],
  },
  {
    id: 'spelling-bee', title: 'Spelling Bee', subject: 'English', level: 'P5', emoji: '🐝', mode: 'practice', timeLimit: 180,
    items: [
      S('Which spelling is correct?', ['becaus', 'becuase', 'because', 'beacause'], 'because', 'b-e-c-a-u-s-e.'),
      S('Which spelling is correct?', ['freind', 'friend', 'frend', 'friennd'], 'friend', '"i before e" in friend.'),
      S('Which spelling is correct?', ['beautiful', 'beutiful', 'beautifull', 'butiful'], 'beautiful', 'b-e-a-u-t-i-f-u-l.'),
      S('Which spelling is correct?', ['tomorow', 'tommorrow', 'tomorrow', 'tomorroe'], 'tomorrow', 'One m, two r\'s.'),
      S('Which spelling is correct?', ['necessary', 'neccessary', 'necesary', 'neccesary'], 'necessary', 'One collar (c), two sleeves (ss).'),
      S('Which spelling is correct?', ['library', 'libary', 'liberry', 'librery'], 'library', 'Don\'t forget the r: lib-RAR-y.'),
      W('Spell the number 40 in words.', 'forty', [], 'Forty has no u, unlike four.'),
      T('"Whether" and "weather" mean the same thing.', false, 'Weather is rain or sun; whether means if.'),
    ],
  },
  {
    id: 'reading-anansi', title: 'Reading: Anansi', subject: 'English', level: 'P5', emoji: '🕷️', mode: 'practice', timeLimit: 0,
    items: [
      S('What did Anansi collect in a pot?', ['Gold', 'Water', 'All the wisdom', 'Honey'], 'All the wisdom', 'He wanted all the world\'s wisdom.'),
      S('Where did he want to hide it?', ['In a river', 'At the top of a tree', 'Under his bed', 'In a cave'], 'At the top of a tree', 'He climbed a tall tree.'),
      S("Who was Anansi's son?", ['Ntikuma', 'Kofi', 'Ananse Jr', 'Okomfo'], 'Ntikuma', 'Ntikuma gave the clever advice.'),
      S('What advice did his son give?', ['Climb faster', 'Tie the pot to your back', 'Use a ladder', 'Give up'], 'Tie the pot to your back', 'Then his arms would be free to climb.'),
      T('At the end, wisdom spread across the world.', true, 'The pot smashed and wisdom spread everywhere.'),
      S('How did Anansi feel when his son helped?', ['Proud', 'Angry', 'Sleepy', 'Hungry'], 'Angry', 'He was upset a child knew better.'),
    ],
  },
  {
    id: 'science-explorer', title: 'Science Explorer', subject: 'Science', level: 'P6', emoji: '🔬', mode: 'practice', timeLimit: 300,
    items: [
      S('What do plants need to make food?', ['Sunlight', 'Darkness', 'Salt', 'Sand only'], 'Sunlight', 'Plants use sunlight in photosynthesis.'),
      S('Water turning into vapour is called…', ['Condensation', 'Evaporation', 'Freezing', 'Melting'], 'Evaporation', 'Liquid to gas is evaporation.'),
      S('Which is a mammal?', ['Tilapia', 'Bat', 'Lizard', 'Frog'], 'Bat', 'Bats feed their young with milk.'),
      T('The Sun is a star.', true, 'Our Sun is the closest star to Earth.'),
      S('Which organ pumps blood around the body?', ['Lungs', 'Brain', 'Heart', 'Stomach'], 'Heart', 'The heart is a muscle that pumps blood.'),
      M('Select ALL the states of matter.', ['Solid', 'Liquid', 'Gas', 'Light'], ['Solid', 'Liquid', 'Gas'], 'Light is energy, not matter.'),
      S('Which food group are beans in?', ['Energy', 'Body-building', 'Protective', 'None'], 'Body-building', 'Beans are rich in protein.'),
      W('Which planet is known as the red planet?', 'Mars', [], 'Mars looks red because of rusty dust.'),
      S('Malaria is spread by…', ['Flies', 'Mosquitoes', 'Ants', 'Bees'], 'Mosquitoes', 'Sleep under a treated net to stay safe.'),
    ],
  },
  {
    id: 'space-quiz', title: 'Space Adventure', subject: 'Science', level: 'JHS1', emoji: '🚀', mode: 'practice', timeLimit: 180,
    items: [
      N('How many planets are in our solar system?', 8, 'Mercury to Neptune: 8 planets.'),
      S('Which is the biggest planet?', ['Earth', 'Saturn', 'Jupiter', 'Neptune'], 'Jupiter', 'Jupiter is more than 11 times wider than Earth.'),
      S('Which planet is closest to the Sun?', ['Venus', 'Mercury', 'Mars', 'Earth'], 'Mercury', 'Mercury is first.'),
      T('The Moon makes its own light.', false, 'The Moon reflects sunlight.'),
      S('How long does Earth take to go around the Sun?', ['1 day', '1 month', '1 year', '10 years'], '1 year', 'About 365 days.'),
      S('What causes day and night?', ['Earth spinning', 'The Moon moving', 'Clouds', 'The Sun switching off'], 'Earth spinning', 'Earth turns once every 24 hours.'),
    ],
  },
  {
    id: 'ict-basics', title: 'ICT Basics', subject: 'ICT', level: 'P6', emoji: '💻', mode: 'practice', timeLimit: 240,
    items: [
      S('Which is an input device?', ['Monitor', 'Printer', 'Keyboard', 'Speaker'], 'Keyboard', 'Keyboards send information in.'),
      S('What does CPU stand for?', ['Central Processing Unit', 'Computer Power Unit', 'Central Print Unit', 'Control Panel Unit'], 'Central Processing Unit', 'It is the brain of the computer.'),
      T('You should share your password with your best friend.', false, 'Passwords are always private.'),
      S('Which is the strongest password?', ['123456', 'ama2010', 'Sun!Drum42Kente', 'password'], 'Sun!Drum42Kente', 'Long and mixed is strongest.'),
      M('Select ALL output devices.', ['Printer', 'Mouse', 'Speakers', 'Monitor'], ['Printer', 'Speakers', 'Monitor'], 'Outputs show or play information.'),
      S('A step-by-step set of instructions is called…', ['A bug', 'An algorithm', 'A virus', 'A browser'], 'An algorithm', 'Algorithms are ordered steps.'),
      S('Which key makes a capital letter?', ['Shift', 'Enter', 'Tab', 'Esc'], 'Shift', 'Hold Shift and press a letter.'),
      W('A mistake in a program is called a…', 'bug', ['a bug'], 'Fixing it is called debugging.'),
    ],
  },
  {
    id: 'coding-logic', title: 'Coding Logic', subject: 'ICT', level: 'JHS2', emoji: '🧩', mode: 'practice', timeLimit: 300,
    items: [
      S('A robot repeats "move forward" 4 times. This is called a…', ['Loop', 'Bug', 'Variable', 'Sprite'], 'Loop', 'Loops repeat instructions.'),
      S('"IF it is raining THEN take an umbrella" is an example of…', ['A loop', 'A condition', 'A variable', 'An output'], 'A condition', 'Conditions make decisions.'),
      N('score = 5, then score = score + 3. What is score?', 8, '5 + 3 = 8.'),
      N('A loop runs 3 times and adds 2 to x each time, starting at x = 1. What is x?', 7, '1 + 2 + 2 + 2 = 7.'),
      T('A variable can store a value that changes.', true, 'Like a labelled box for a number or word.'),
      S('Which shape is drawn by "repeat 4 times: forward 10, turn right 90°"?', ['Triangle', 'Square', 'Circle', 'Hexagon'], 'Square', '4 equal sides and 4 right turns.'),
    ],
  },
  {
    id: 'business-basics', title: 'Business Basics', subject: 'Business', level: 'JHS2', emoji: '🍅', mode: 'practice', timeLimit: 300,
    items: [
      S('Profit is…', ['Revenue + costs', 'Revenue − costs', 'Costs − revenue', 'Only revenue'], 'Revenue − costs', 'Money in minus money out.'),
      N('You buy tomatoes for 40 coins and sell them for 65. What is the profit?', 25, '65 − 40 = 25.'),
      S('Floods damage tomato farms. What happens to tomato prices?', ['They rise', 'They fall', 'No change', 'They become free'], 'They rise', 'Less supply → higher prices.'),
      S('Which is a cost for a market stall?', ['Rent', 'Sales', 'Customers', 'Profit'], 'Rent', 'Rent is money paid out.'),
      T('Spoiled stock is a loss for the business.', true, 'You paid for it but cannot sell it.'),
      S('If your price is much higher than the market price…', ['More customers buy', 'Fewer customers buy', 'Nothing changes', 'Customers pay double'], 'Fewer customers buy', 'Shoppers go to cheaper sellers.'),
      M('Select ALL that are money IN.', ['Sales', 'Rent', 'Transport', 'A customer pays'], ['Sales', 'A customer pays'], 'Revenue is money coming in.'),
      W('What word means "how much people want to buy"?', 'demand', [], 'Demand vs supply.'),
    ],
  },
  {
    id: 'needs-wants', title: 'Needs, Wants and Saving', subject: 'Business', level: 'P5', emoji: '🐷', mode: 'practice', timeLimit: 0,
    items: [
      S('Which is a need?', ['Sweets', 'Water', 'Toy car', 'Video game'], 'Water', 'We need water to live.'),
      S('Which is a want?', ['Medicine', 'Food', 'New football', 'School books'], 'New football', 'Nice to have, but not needed.'),
      N('You save 4 cedis a week for 5 weeks. How much do you save?', 20, '4 × 5 = 20.'),
      T('Saving helps you prepare for emergencies.', true, 'Savings give you a safety net.'),
      S('Where is a safe place to keep savings?', ['Under a rock', 'A bank or susu account', 'In your pocket', 'With a stranger'], 'A bank or susu account', 'Banks and susu groups keep money safe.'),
    ],
  },
  {
    id: 'ghana-pride', title: 'Ghana Pride', subject: 'Creative Arts', level: 'P6', emoji: '🇬🇭', mode: 'practice', timeLimit: 240,
    items: [
      S('What is the capital of Ghana?', ['Kumasi', 'Accra', 'Tamale', 'Cape Coast'], 'Accra', 'Accra is the capital city.'),
      N('In what year did Ghana gain independence?', 1957, '6 March 1957.', 0),
      S('What does the black star on the flag stand for?', ['Night', 'African freedom', 'Gold', 'Forests'], 'African freedom', 'The lodestar of African freedom.'),
      S('Kente is famous in which town?', ['Bonwire', 'Tema', 'Ho', 'Wa'], 'Bonwire', 'Bonwire is a famous weaving village.'),
      S('Which is the largest man-made lake in Ghana?', ['Lake Bosomtwe', 'Lake Volta', 'Lake Victoria', 'Lake Chad'], 'Lake Volta', 'Lake Volta was created by the Akosombo Dam.'),
      M('Select ALL colours on the Ghana flag.', ['Red', 'Gold', 'Blue', 'Green', 'Black'], ['Red', 'Gold', 'Green', 'Black'], 'Red, gold, green and a black star.'),
      W('Who was Ghana\'s first president? (surname)', 'Nkrumah', ['Kwame Nkrumah', 'Dr Kwame Nkrumah'], 'Dr Kwame Nkrumah led Ghana to independence.'),
    ],
  },
  {
    id: 'shs-algebra', title: 'Algebra Starter', subject: 'Maths', level: 'SHS1', emoji: '✖️', mode: 'exam', timeLimit: 420,
    items: [
      N('Solve: x + 7 = 15. x = ?', 8, '15 − 7 = 8.'),
      N('Solve: 3x = 27. x = ?', 9, '27 ÷ 3 = 9.'),
      N('Solve: 2x − 5 = 11. x = ?', 8, '2x = 16, so x = 8.'),
      S('Simplify 4a + 3a − 2a.', ['5a', '9a', 'a', '7a'], '5a', '4 + 3 − 2 = 5.'),
      N('If y = 3x + 2 and x = 4, what is y?', 14, '3 × 4 + 2 = 14.'),
      S('Expand 2(x + 5).', ['2x + 5', '2x + 10', 'x + 10', '2x + 7'], '2x + 10', 'Multiply both terms by 2.'),
      T('x² means x × 2.', false, 'x² means x × x.'),
      N('The perimeter of a square is 36 cm. How long is one side (cm)?', 9, '36 ÷ 4 = 9.'),
    ],
  },
];

function build(def: QuizDef): { quiz: Quiz; keys: Record<string, QuizKey> } {
  const keys: Record<string, QuizKey> = {};
  const questions: QuizQuestion[] = def.items.map(([q, key], i) => {
    const id = `q${i + 1}`;
    keys[id] = key;
    return { id, points: 1, ...q };
  });
  const { items: _items, ...meta } = def;
  void _items;
  return { quiz: { ...meta, questions }, keys };
}

export const QUIZ_BANK = DEFS.map(build);
