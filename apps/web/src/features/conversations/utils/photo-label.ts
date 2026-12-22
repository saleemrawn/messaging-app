// Alt text for a message's image: "Photo from Aisha", or "Photo 2 of 3 from
// Aisha" when it was sent with others. `from` is a first name or "you".
function getPhotoLabel(index: number, count: number, from: string): string {
  const photo =
    count === 1 ? "Photo" : `Photo ${String(index + 1)} of ${String(count)}`;
  return `${photo} from ${from}`;
}

export { getPhotoLabel };
