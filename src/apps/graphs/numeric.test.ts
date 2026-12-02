import { describe, it, expect } from 'vitest';
import { compileFn } from './expr';
import { findZero, findExtremum, derivative, integrate, findInflection, allZeros } from './numeric';
import { fmt } from './format';

const F = (s: string) => compileFn(s, 'x');

describe('numeric', () => {
  it('zeros', () => {
    expect(findZero(F('x^2+6x+8'), -5, -3.5)).toBe(-4);
    expect(findZero(F('x^2+6x+8'), -3, 0)).toBe(-2);
    expect(findZero(F('x^2-2'), 0, 3)).toBeCloseTo(Math.SQRT2, 12);
    expect(findZero(F('(x-2)^2'), 0, 5)).toBeCloseTo(2, 6);
    expect(findZero(F('1/x'), -1, 1)).toBeNaN();
    expect(findZero(F('ln(x)-1'), 0.1, 5)).toBeCloseTo(Math.E, 12);
    expect(allZeros(F('sin(x)'), -7, 7).length).toBe(5);
  });
  it('extrema', () => {
    expect(findExtremum(F('x^2+6x+8'), -10, 10, 'min')).toBe(-3);
    expect(findExtremum(F('x^3-3x'), -3, 0, 'max')).toBeCloseTo(-1, 7);
    expect(findExtremum(F('x*e^(-x)'), 0, 5, 'max')).toBeCloseTo(1, 7);
    expect(findExtremum(F('abs(x-1)'), -3, 3, 'min')).toBeCloseTo(1, 7);
  });
  it('derivative and integral', () => {
    expect(derivative(F('x^3'), 2)).toBeCloseTo(12, 8);
    expect(derivative(F('sin(x)'), 0)).toBeCloseTo(1, 10);
    expect(integrate(F('x^2'), 0, 3)).toBeCloseTo(9, 10);
    expect(integrate(F('e^x'), 0, 1)).toBeCloseTo(Math.E - 1, 10);
    expect(integrate(F('1/x'), 1, Math.E)).toBeCloseTo(1, 10);
    expect(integrate(F('sqrt(4-x^2)'), -2, 2)).toBeCloseTo(2 * Math.PI, 6);
  });
  it('inflection', () => {
    expect(findInflection(F('x^3-3x^2'), -2, 4)).toBeCloseTo(1, 5);
  });
  it('formatting', () => {
    expect(fmt(-4)).toBe('−4');
    expect(fmt(1.41421356)).toBe('1.41');
    expect(fmt(1234.5)).toBe('1230');
    expect(fmt(0.000012345)).toBe('1.23ᴇ−5');
    expect(fmt(2.5, { mode: 'fix', n: 2 })).toBe('2.50');
    expect(fmt(-0.0001, { mode: 'fix', n: 2 })).toBe('0.00');
  });
});
