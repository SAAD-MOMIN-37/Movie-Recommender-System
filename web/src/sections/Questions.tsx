const QA: [string, string][] = [
  ['Why can’t I find a recent film?', 'The collection is the TMDB 5000 dataset, which stops in early 2017. Most of it is in English, so films in other languages are thin on the shelves.'],
  ['Is this ChatGPT underneath?', 'No. It counts and weighs the words and names attached to each film, so every pick can show its reasons. A description is matched against genres, people, themes and plot words the films already have, and we show how it was read.'],
  ['What do you keep about me?', 'Nothing on a server. Picks are worked out in your browser and your saved films stay in it. Posters load straight from TMDB, so TMDB’s servers see which pictures you open. For the few films it has no poster for, the page asks our server by the film’s number.'],
  ['Why is a pick so far off?', 'Usually the plot summary is short, or two films share an unusual word by chance. The bar under each pick shows what matched, and the filters are a quick way to steer it.'],
]

export default function Questions() {
  return (
    <section className="sec wrap faq" id="questions">
      <h2>Questions</h2>
      <div>{QA.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
    </section>
  )
}
