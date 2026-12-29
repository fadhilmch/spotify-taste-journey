import '@testing-library/jest-dom/vitest';

// jsdom has no layout, so it cannot scroll.
if (typeof window !== 'undefined') window.scrollTo = () => {};
