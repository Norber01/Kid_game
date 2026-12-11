export default function Offline() {
  return (
    <div className="grid min-h-screen place-items-center p-6 text-center">
      <div>
        <div className="text-6xl">📶</div>
        <h1 className="mt-3 text-3xl font-extrabold">You are offline</h1>
        <p className="mt-2 text-muted">Pages you opened before still work. Lessons and Lesson Blast work offline, and finished lessons are sent when you are back online. Quizzes, Game Zone scores and Business World need the internet so they are graded fairly.</p>
        <a href="/learn/" className="mt-5 inline-block rounded-full bg-ink px-6 py-3 font-bold text-white">Go to my lessons</a>
      </div>
    </div>
  );
}
