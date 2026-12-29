import styles from "@/app/goodreads-alternative/page.module.css"
import { jsonLd } from "@/lib/structured-data"
import type { QuickAnswer } from "@/lib/comparison-pages"

// Short visible answers on the public landing pages. The FAQPage data is built from the
// same list, so it always matches what readers see. Server-rendered, no script needed.
export default function QuickAnswers({ id, answers }: { id: string; answers: readonly QuickAnswer[] }) {
  const faq = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: answers.map(a => ({ "@type": "Question", name: a.question, acceptedAnswer: { "@type": "Answer", text: a.answer } })),
  }
  return (
    <section className={styles.steps} aria-labelledby={id}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(faq) }} />
      <h2 id={id} className={styles.sectionTitle}>Quick answers</h2>
      <div className={styles.stepList}>
        {answers.map(a => (
          <div key={a.question}>
            <h3 className={styles.answerTitle}>{a.question}</h3>
            <p className={styles.stepText}>{a.answer}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
