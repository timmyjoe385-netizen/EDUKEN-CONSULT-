import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';

type FlashcardMistake = {
  id: string;
  subject: string;
  question_snapshot: { prompt?: string; options?: string[]; correctOption?: string; explanation?: string };
  resolved_at: string | null;
};

export default function StudentFlashcards({ mistakes }: { mistakes: FlashcardMistake[] }) {
  const cards = useMemo(() => mistakes.filter(item =>
    !item.resolved_at &&
    Boolean(item.question_snapshot?.prompt) &&
    Boolean(item.question_snapshot?.correctOption)
  ), [mistakes]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const current = cards[index];

  if (!cards.length) {
    return (
      <section className="student-flashcards" aria-labelledby="student-flashcards-title">
        <div className="student-progress-recent-heading">
          <strong id="student-flashcards-title">Revision Flashcards</strong>
          <span>Turn mistakes into revision</span>
        </div>
        <p className="student-progress-status">Your flashcards will be created from questions you have missed in a graded practice session. Complete a signed-in practice session to build your first set.</p>
      </section>
    );
  }

  const answerIndex = ['A', 'B', 'C', 'D'].indexOf(String(current.question_snapshot.correctOption).toUpperCase());
  const answer = answerIndex >= 0
    ? current.question_snapshot.options?.[answerIndex]
    : current.question_snapshot.correctOption;

  const move = (direction: number) => {
    setIndex(value => (value + direction + cards.length) % cards.length);
    setRevealed(false);
  };

  return (
    <section className="student-flashcards" aria-labelledby="student-flashcards-title">
      <div className="student-progress-recent-heading">
        <strong id="student-flashcards-title">Revision Flashcards</strong>
        <span>{cards.length} questions to revise</span>
      </div>
      <div className="student-flashcards-progress" aria-live="polite">Card {index + 1} of {cards.length} · {current.subject || 'Practice'}</div>
      <article className={revealed ? 'student-flashcard is-revealed' : 'student-flashcard'}>
        {!revealed ? (
          <>
            <span className="cbt-eyebrow">QUESTION</span>
            <h4>{current.question_snapshot.prompt}</h4>
            {current.question_snapshot.options?.length ? (
              <ol type="A">{current.question_snapshot.options.map((option, optionIndex) => <li key={optionIndex}>{option}</li>)}</ol>
            ) : null}
            <button className="cbt-primary-button" type="button" onClick={() => setRevealed(true)}>Reveal answer</button>
          </>
        ) : (
          <>
            <span className="cbt-eyebrow">CORRECT ANSWER</span>
            <h4>{answer || 'Answer unavailable'}</h4>
            {current.question_snapshot.explanation ? <p>{current.question_snapshot.explanation}</p> : null}
            <button className="cbt-secondary-button" type="button" onClick={() => setRevealed(false)}><RotateCcw size={15}/> Show question again</button>
          </>
        )}
      </article>
      <div className="student-flashcards-controls">
        <button className="cbt-secondary-button" type="button" onClick={() => move(-1)} disabled={cards.length < 2}><ArrowLeft size={15}/> Previous</button>
        <button className="cbt-primary-button" type="button" onClick={() => move(1)} disabled={cards.length < 2}>Next card <ArrowRight size={15}/></button>
      </div>
      <p className="student-progress-footnote">These cards use your own saved, graded mistakes. Correct answers are shown only after you reveal them.</p>
    </section>
  );
}
