import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

interface QrMatrixProps {
  value: string;
  size?: number;
  darkColor?: string;
  lightColor?: string;
}

const GRID_SIZE = 15;

function isFinderCell(r: number, c: number): boolean | null {
  const inCorner = (tr: number, tc: number) => {
    const dr = r - tr;
    const dc = c - tc;
    if (dr < 0 || dr > 4 || dc < 0 || dc > 4) return null;
    if (dr === 0 || dr === 4 || dc === 0 || dc === 4) return true;
    if (dr === 2 && dc === 2) return true;
    return false;
  };

  return (
    inCorner(0, 0) ??
    inCorner(0, GRID_SIZE - 5) ??
    inCorner(GRID_SIZE - 5, 0)
  );
}

export function QrMatrix({
  value,
  size = 165,
  darkColor = '#0F172A',
  lightColor = '#FFFFFF',
}: QrMatrixProps) {
  const cells = useMemo(() => {
    let seed = 2166136261;
    for (let i = 0; i < value.length; i += 1) {
      seed ^= value.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }

    const matrix: boolean[][] = [];
    for (let r = 0; r < GRID_SIZE; r += 1) {
      const row: boolean[] = [];
      for (let c = 0; c < GRID_SIZE; c += 1) {
        const finder = isFinderCell(r, c);
        if (finder !== null) {
          row.push(finder);
        } else if ((r === 5 && c < 6) || (c === 5 && r < 6)) {
          row.push(false);
        } else {
          seed ^= (r + 1) * 37 + (c + 1) * 13;
          seed = Math.imul(seed, 16777619);
          row.push((seed >>> 0) % 10 > 4);
        }
      }
      matrix.push(row);
    }
    return matrix;
  }, [value]);

  const cellSize = Math.floor(size / GRID_SIZE);

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: lightColor,
          padding: 12,
          borderRadius: 16,
        },
      ]}>
      {cells.map((row, rIdx) => (
        <View key={rIdx} style={styles.row}>
          {row.map((filled, cIdx) => (
            <View
              key={cIdx}
              style={{
                width: cellSize,
                height: cellSize,
                backgroundColor: filled ? darkColor : lightColor,
                borderRadius: 1.5,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
  },
});
