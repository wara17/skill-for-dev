import "@testing-library/jest-dom";

// `server-only` throws outside the react-server build; in tests it is a no-op.
jest.mock("server-only", () => ({}));

// antd and other UI libraries read these browser APIs that jsdom lacks.
if (typeof window !== "undefined") {
  window.matchMedia ??= (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
