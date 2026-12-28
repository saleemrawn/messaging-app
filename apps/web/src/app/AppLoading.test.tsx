import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import AppLoading from "./AppLoading.tsx";

const SLOW_DELAY_MS = 4_000;
const WAKING_MESSAGE = /waking up the server/i;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

test("shows only the logo while loading is quick", () => {
  render(<AppLoading />);

  act(() => {
    vi.advanceTimersByTime(SLOW_DELAY_MS - 1);
  });

  expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  expect(screen.queryByText(WAKING_MESSAGE)).not.toBeInTheDocument();
});

test("explains the wait once loading is slow", () => {
  render(<AppLoading />);

  act(() => {
    vi.advanceTimersByTime(SLOW_DELAY_MS);
  });

  expect(screen.getByText(WAKING_MESSAGE)).toBeInTheDocument();
});
