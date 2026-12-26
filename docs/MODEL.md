# The model

A content-based recommender: it compares films by what they are, not by who watched them.

## Data

The TMDB 5000 dataset: 4,803 films, of which the 4,799 with a plot summary are used. It stops at early 2017 and is
mostly in English.

The first version joined the two TMDB files on title. Films that share a title, such as *Batman* (1966) and *Batman*
(1989), got each other's cast and director. They are now joined on the TMDB id.

## Five kinds of clue

| Clue | Source | Weight |
|---|---|---|
| Story | plot summary and tagline, single words and pairs | 0.42 |
| Themes | TMDB keywords | 0.21 |
| Cast | first five billed | 0.20 |
| Genre | all genres | 0.13 |
| Director | every credited director | 0.04 |

Each clue becomes its own unit-length TF-IDF vector, so rare terms count for more. The similarity of two films is the
weighted sum of the five cosine similarities. Names are kept whole: "Tom Hanks" never matches "Tom Hardy".

The first version put everything in one bag of raw word counts (`CountVectorizer`), so long plot summaries drowned out
the cast and director. The site described it as TF-IDF, which was not accurate; it is now.

## Ranking

- **One film:** similarity × (0.85 + 0.15 × quality). Quality comes from the TMDB rating, pulled towards the average when
  there are few votes.
- **Two or three films:** half the average similarity plus half the weakest one, so a pick has to resemble all of them.
  *Toy Story* with *Alien* gives *Galaxy Quest*.
- **Filters** apply to the whole catalogue before the top picks are taken.

## Described searches

"A funny 90s film with Jim Carrey" is read without a language model. Words are looked up in a small
[lexicon](../recommender/lexicon.json) and in the genres, people, themes and plot words the films already have:

- Genres, people, years, length, language and "best" are requirements. "Not scary" rules a genre out.
- Everything else is scored like a film's own clues. Genres and people then count for less, since every result has them.
- "Like Inception" adds that film, and half the score comes from it.
- If no film has all the genres, they become preferences and the answer says so.

It has not been measured the way the film picks have; the tests cover worked examples. It knows words, not meaning:
"a film that will cheer me up" finds little.

## Does it work?

Given one film of a series, how many of the others reach its top five? Series are read from titles, which the model
never sees. There are 187 series. Weights were chosen on about half of them; the numbers below are from the other half
(219 films).

| | Rest of the series found | At least one found |
|---|---|---|
| First version | 65.9% | 70.3% |
| This version | **88.8%** | **90.4%** |

Reproduce with `python scripts/evaluate.py`; `--search` repeats the weight search.

### What this does not show

- It is a test of whether related films end up together. Nobody's enjoyment was measured; that needs ratings from
  real people, such as MovieLens.
- Sequels share cast and characters, so the test favours those clues.
- Series are found by a rule over titles, which misses some (*The Dark Knight* and *Batman Begins*) and wrongly groups a few
  unrelated films with similar names. Both versions are judged on the same list.

## In the browser

`scripts/export_static.py` writes the matrix (4,799 films × about 28,000 terms, 0.9 MB) for the website, and
`web/src/lib/engine.ts` scores it there. `tests/test_api.py` checks that both engines give the same answers.
