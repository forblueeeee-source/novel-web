/**
 * URL 规范化工具函数测试
 */
import { describe, it, expect } from 'vitest';
import { normalizeHttpUrl, getDomain, getDomainInitial } from '../urlNormalizer';

describe('normalizeHttpUrl', () => {
  it('should add https:// to bare domain', () => {
    expect(normalizeHttpUrl('google.com')).toBe('https://google.com/');
  });

  it('should keep existing protocol', () => {
    expect(normalizeHttpUrl('http://example.com')).toBe('http://example.com/');
    expect(normalizeHttpUrl('https://example.com')).toBe('https://example.com/');
  });

  it('should return null for invalid URLs', () => {
    expect(normalizeHttpUrl('')).toBeNull();
    expect(normalizeHttpUrl('not a url')).toBeNull();
  });

  it('should reject non-http protocols', () => {
    expect(normalizeHttpUrl('ftp://example.com')).toBeNull();
    expect(normalizeHttpUrl('file:///etc/passwd')).toBeNull();
  });

  it('should handle URLs with paths and queries', () => {
    const result = normalizeHttpUrl('example.com/path?query=1');
    expect(result).toBe('https://example.com/path?query=1');
  });
});

describe('getDomain', () => {
  it('should extract domain from URL', () => {
    expect(getDomain('https://www.google.com/search')).toBe('www.google.com');
    expect(getDomain('example.com')).toBe('example.com');
  });

  it('should return null for invalid URLs', () => {
    expect(getDomain('not a url')).toBeNull();
  });
});

describe('getDomainInitial', () => {
  it('should get first letter of domain', () => {
    expect(getDomainInitial('https://google.com')).toBe('G');
    expect(getDomainInitial('https://www.example.com')).toBe('E');
  });

  it('should return ? for invalid URLs', () => {
    expect(getDomainInitial('invalid')).toBe('?');
  });

  it('should handle special cases', () => {
    expect(getDomainInitial('https://123.com')).toBe('1');
    expect(getDomainInitial('https://www.123.com')).toBe('1');
  });
});
