import { describe, it, expect } from 'vitest';
import { compileFn, prettify, parse, ExprError } from './expr';

const f = (s: string, x: number, deg = false) => compileFn(s, 'x', { degrees: deg })(x);

describe('expr', () => {
  it('basic arithmetic and precedence', () => {
    expect(f('x^2+6x+8', -4)).toBe(0);
    expect(f('-x^2', 3)).toBe(-9);
    expect(f('2^-1', 0)).toBe(0.5);
    expect(f('2^3^2', 0)).toBe(512);
    expect(f('3(x+1)(x-1)', 2)).toBe(9);
    expect(f('x/2x', 4)).toBe(8);
    expect(f('x²+x³', 2)).toBe(12);
  });
  it('unicode and functions', () => {
    expect(f('√(x)', 9)).toBe(3);
    expect(f('√x+1', 9)).toBe(4);
    expect(f('2·x−1', 3)).toBe(5);
    expect(f('ℯ^(ln(x))', 5)).toBeCloseTo(5);
    expect(f('e^0+π', 0)).toBeCloseTo(1 + Math.PI);
    expect(f('2sin(x)', Math.PI / 2)).toBeCloseTo(2);
    expect(f('sin(x)', 90, true)).toBeCloseTo(1);
    expect(f('log(100)+log(8,2)', 0)).toBeCloseTo(5);
    expect(f('abs(x)', -3)).toBe(3);
    expect(f('x^(1/3)', -8)).toBeCloseTo(-2);
    expect(f('nCr(5,2)', 0)).toBe(10);
    expect(f('3!', 0)).toBe(6);
    expect(f('2E3', 0)).toBe(2000);
  });
  it('domain restriction', () => {
    expect(f('x^2 | x>0', 2)).toBe(4);
    expect(f('x^2 | x>0', -2)).toBeNaN();
    expect(f('x | 0<x<3', 2)).toBe(2);
    expect(f('x | 0<x<3', 4)).toBeNaN();
    expect(f('x | x≤1 or x≥5', 6)).toBe(6);
  });
  it('function references', () => {
    const f1 = compileFn('x^2', 'x');
    const g = compileFn('f1(x)+f1(2)', 'x', { resolve: n => (n === 'f1' ? f1 : undefined) });
    expect(g(3)).toBe(13);
  });
  it('errors', () => {
    expect(() => compileFn('y+1', 'x')).toThrow(ExprError);
    expect(() => parse('(x+1')).toThrow(ExprError);
    expect(() => parse('sin x')).toThrow(/brackets/);
    expect(() => parse('')).toThrow();
  });
  it('pretty prints like the handheld', () => {
    expect(prettify('x^2+6*x+8')).toBe('x²+6·x+8');
    expect(prettify('x^2+6x+8')).toBe('x²+6·x+8');
    expect(prettify('-3(x-1)^2')).toBe('−3·(x−1)²');
    expect(prettify('e^(-x)')).toBe('ℯ^(−x)');
  });
});
