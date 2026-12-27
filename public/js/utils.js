const ifNumBeforeLastIsOne = (n) => `${n}`.slice(0, -1).endsWith('1');
const ifEndsWithOne = (n) => `${n}`.endsWith('1');
const ifEndsWithTwoOrThreeOrFour = (n) => `${n}`.endsWith('2') || `${n}`.endsWith('3') || `${n}`.endsWith('4');

export function getCoordText(n) {
  switch (true) {
    case ifEndsWithOne(n) && !ifNumBeforeLastIsOne(n): {
      return `${n} координату`;
    }
    case ifEndsWithTwoOrThreeOrFour(n) && !ifNumBeforeLastIsOne(n): {
      return `${n} координати`;
    }
    default: {
      return `${n} координат`;
    }
  }
}

export function getPlaceText(n) {
  return ifEndsWithOne(n) && !ifNumBeforeLastIsOne(n) ? `${n} місці` : `${n} місцях`;
}
