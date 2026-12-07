/**
 * Cover addresses as they are pasted or found are often a poor version of the image:
 * Amazon's "_AC_UF350,350_" puts the cover inside a white square, small; Google Books' thumbnail is ~128 px.
 * These turn them into the plain, full-size original.
 */
export function cleanCoverUrl(url: string | null | undefined): string | null {
  if (!url) return url ?? null
  let u = url.trim()
  // Amazon: …/images/W/<temporary token>/images/I/<id>._AC_UF1000,1000_QL80_.jpg → …/images/I/<id>.jpg
  const amazon = u.match(/^https?:\/\/(?:m\.media-amazon\.com|images-na\.ssl-images-amazon\.com|images-[a-z]{2}\.ssl-images-amazon\.com)\/images\/(?:W\/[^/]+\/)?(?:images\/)?I\/([A-Za-z0-9+%-]+)\.[^/]*$/)
  if (amazon) return `https://m.media-amazon.com/images/I/${amazon[1]}.jpg`
  // Google Books: https, no curled page corner, and a bigger picture than the thumbnail
  if (/^https?:\/\/books\.google(usercontent)?\.[a-z.]+\/books\/(content|publisher)/.test(u)) {
    u = u.replace(/^http:/, 'https:').replace(/&edge=curl/g, '')
    if (!/[?&]fife=/.test(u)) u += `${u.includes('?') ? '&' : '?'}fife=w800-h1200`
    return u
  }
  return u.replace(/^http:\/\//, 'https://')
}
