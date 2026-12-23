// Cover colours for films without a poster, like the coloured spines on a rental shelf.
const COLOURS: Record<string, string> = {
  Action: '#D9472B', Adventure: '#E89B12', Animation: '#2E9E4F', Comedy: '#F5C518', Crime: '#3B3F4A', Documentary: '#7A5A3A',
  Drama: '#6D3FA6', Family: '#0E9C9A', Fantasy: '#5B5BD6', History: '#8A6A4F', Horror: '#26222B', Music: '#C7366F',
  Mystery: '#34506B', Romance: '#E0557F', 'Science Fiction': '#1F6FD1', Thriller: '#4A5A66', War: '#5A6B2F', Western: '#A0582D',
}
export const coverColour = (genres: string[]) => COLOURS[genres[0]] ?? '#56658A'

/** Readable text colour for a background: ink on light covers, white on dark ones. */
export function textOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.32 ? '#14204A' : '#FFFFFF'
}
