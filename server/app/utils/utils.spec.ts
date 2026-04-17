import { formatError } from './utils';

describe('utils', () => {
    it('formatError should return Error.message for Error instances', () => {
        expect(formatError(new Error('boom'))).toBe('boom');
    });

    it('formatError should return raw string values', () => {
        expect(formatError('simple message')).toBe('simple message');
    });

    it('formatError should use message when object contains a string message property', () => {
        expect(formatError({ message: 'from-object' })).toBe('from-object');
    });

    it('formatError should stringify unknown values when possible', () => {
        expect(formatError({ foo: 'bar' })).toBe('{"foo":"bar"}');
    });

    it('formatError should return fallback when object cannot be stringified', () => {
        const circularValue: { self?: unknown } = {};
        circularValue.self = circularValue;

        expect(formatError(circularValue)).toBe('Unknown error');
    });
});
