import { describe, test, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdminDatasets from "./AdminDatasets";
import type { DatasetPage, DatasetSample } from "../../../shared/api/adminApi";

const api = vi.hoisted(() => ({ listDatasets: vi.fn(), getDatasetAudio: vi.fn() }));
vi.mock("../../../shared/api/adminApi", () => ({ adminApi: api }));

const sample = (overrides: Partial<DatasetSample> = {}): DatasetSample => ({
  sample_id: 4,
  session_id: 31,
  question_index: 1,
  face_photos: ["data:image/jpeg;base64,AAA", "data:image/jpeg;base64,BBB"],
  fer_emotion: "Sad",
  fer_confidence: 0.82,
  ser_emotion: "Neutral",
  ser_confidence: 0.6,
  audio_bytes: 2048,
  created_at: "2026-11-26T01:00:00Z",
  ...overrides,
});

const page = (overrides: Partial<DatasetPage> = {}): { data: DatasetPage } => ({
  data: {
    samples: [sample()],
    total: 1,
    page: 1,
    limit: 12,
    collecting: true,
    counts: { fer: { Sad: 1 }, ser: { Neutral: 1 } },
    ...overrides,
  },
});

describe("AdminDatasets", () => {
  beforeEach(() => {
    api.listDatasets.mockReset();
    api.getDatasetAudio.mockReset();
  });

  test("shows each sample with its session, question, photos and both model readings — no names", async () => {
    api.listDatasets.mockResolvedValue(page());
    render(<AdminDatasets />);

    expect(await screen.findByText("Sample #4 · Session #31 · Q2")).toBeInTheDocument();
    expect(screen.getAllByRole("img")).toHaveLength(2);
    expect(screen.getByText("Sad 82%")).toBeInTheDocument();
    expect(screen.getByText("Neutral 60%")).toBeInTheDocument();
    expect(screen.getByText("1 sample collected")).toBeInTheDocument();
    expect(screen.getByText("Collection is ON")).toBeInTheDocument();
    expect(screen.getByText(/Angry 0 · Happy 0 · Neutral 0 · Sad 1/)).toBeInTheDocument();
  });

  test("loads and plays the voice only when asked", async () => {
    api.listDatasets.mockResolvedValue(page());
    api.getDatasetAudio.mockResolvedValue({ data: { audio: "data:audio/webm;base64,AAA" } });
    render(<AdminDatasets />);

    await userEvent.click(await screen.findByRole("button", { name: /play voice/i }));
    expect(api.getDatasetAudio).toHaveBeenCalledWith(4);
    expect(await screen.findByLabelText("Voice of sample 4")).toHaveAttribute("src", "data:audio/webm;base64,AAA");
  });

  test("says when an answer has no voice or no photos", async () => {
    api.listDatasets.mockResolvedValue(page({ samples: [sample({ audio_bytes: 0, face_photos: [] })] }));
    render(<AdminDatasets />);

    expect(await screen.findByText("No voice recording.")).toBeInTheDocument();
    expect(screen.getByText("No face photos for this answer.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /play voice/i })).not.toBeInTheDocument();
  });

  test("shows an empty state, and that collection is off", async () => {
    api.listDatasets.mockResolvedValue(page({ samples: [], total: 0, collecting: false, counts: { fer: {}, ser: {} } }));
    render(<AdminDatasets />);

    expect(await screen.findByText("No samples collected yet.")).toBeInTheDocument();
    expect(screen.getByText("Collection is OFF")).toBeInTheDocument();
  });

  test("pages through older samples", async () => {
    api.listDatasets.mockResolvedValue(page({ total: 30 }));
    render(<AdminDatasets />);

    expect(await screen.findByText("Page 1 of 3")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /older/i }));
    expect(api.listDatasets).toHaveBeenLastCalledWith(2);
  });

  test("shows an error when the list can't load", async () => {
    api.listDatasets.mockRejectedValue(new Error("network"));
    render(<AdminDatasets />);

    expect(await screen.findByText("Couldn't load the collected samples.")).toBeInTheDocument();
  });
});
