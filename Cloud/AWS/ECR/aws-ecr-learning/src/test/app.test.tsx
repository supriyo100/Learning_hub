import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import App from "../components/App";
import { FIGURES, LABS } from "../modules/assets";
import { MODULES } from "../modules";

const open = (id: string) => {
  location.hash = `#/${id}`;
  return render(<App />);
};

test("there are 18 modules, 15 labs and every figure is attached to one", () => {
  expect(MODULES).toHaveLength(18);
  expect(LABS).toHaveLength(15);
  expect(FIGURES).toHaveLength(41);
  for (const f of FIGURES) {
    expect(MODULES.map((m) => m.id)).toContain(f.module);
    expect(f.url).toBeTruthy();
  }
});

test.each(MODULES.map((m) => m.id))("module %s renders with facet tabs and no empty widget", (id) => {
  const { container } = open(id);
  expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  expect(screen.getAllByRole("tab")).toHaveLength(8);
  for (const sim of container.querySelectorAll("[data-sim]")) expect(sim.childElementCount).toBeGreaterThan(0);
  expect(container.innerHTML).not.toContain("undefined</");
});

test("navigation follows the hash", async () => {
  open("overview");
  await userEvent.click(screen.getByRole("link", { name: "Lifecycle policies" }));
  act(() => { window.dispatchEvent(new HashChangeEvent("hashchange")); });
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Lifecycle policies");
});

test("facet tabs switch, including interview questions", async () => {
  open("ecs");
  await userEvent.click(screen.getByRole("tab", { name: "Interview questions" }));
  expect(within(screen.getByRole("tabpanel")).getByText(/How does ECS authenticate/)).toBeInTheDocument();
});

test("lifecycle simulator: defaults, then the broad-rule mistake", async () => {
  open("lifecycle");
  expect(screen.getByText(/images would expire/)).toHaveTextContent("3 of 9");
  await userEvent.click(screen.getByRole("button", { name: "Mistake: broad rule first" }));
  expect(screen.getByText(/images would expire/)).toHaveTextContent("4 of 9");
});

test("versioning: a moved tag, then an immutable rejection", async () => {
  const { container } = open("versioning");
  await userEvent.click(screen.getByRole("button", { name: "Build and push a new version" }));
  await userEvent.click(screen.getByRole("button", { name: "Push newest build as latest" }));
  expect(container.querySelector(".digest.live")).toHaveTextContent("sha256:9ab27d");
  await userEvent.click(screen.getByLabelText("Immutable repository"));
  await userEvent.click(screen.getByRole("button", { name: "Push newest build as latest" }));
  expect(screen.getByText(/ImageTagAlreadyExistsException/)).toBeInTheDocument();
});

test("troubleshooter shows the chosen error", async () => {
  open("push");
  await userEvent.click(screen.getByRole("button", { name: "Wrong AWS region" }));
  expect(screen.getByRole("heading", { level: 3, name: "Wrong AWS region" })).toBeInTheDocument();
});

test("copy button copies the code block", async () => {
  const user = userEvent.setup();
  open("pull");
  await user.click(screen.getAllByRole("button", { name: "Copy" })[0]);
  expect(await navigator.clipboard.readText()).toContain("docker pull");
});

test("search finds modules and says so when nothing matches", async () => {
  open("overview");
  await userEvent.type(screen.getByRole("searchbox"), "sinceImageTransitioned");
  expect(screen.getByText(/1 module\(s\) match/)).toBeInTheDocument();
  await userEvent.type(screen.getByRole("searchbox"), "zzz");
  expect(screen.getByText(/0 module\(s\) match/)).toBeInTheDocument();
});

test("progress and theme are remembered", async () => {
  const first = open("build");
  await userEvent.click(screen.getByRole("button", { name: "Mark complete" }));
  await userEvent.click(screen.getByRole("button", { name: "Dark theme" }));
  first.unmount();
  open("build");
  expect(screen.getByRole("button", { name: "Completed ✓" })).toBeInTheDocument();
  expect(document.documentElement.dataset.theme).toBe("dark");
});

test("each picture's caption belongs to its source file", () => {
  const pairs: [string, string][] = [
    ["ml-webapp-codepipeline", "AWS CodePipeline _"],
    ["ecr-dev-prod-accounts", "Containers"],
    ["ecr-multi-account-multi-region", "Containers2"],
    ["public-to-private-lambda", "ECR Public Gallery Using CDK"],
    ["fargate-efs-ml-app", "ECS Fargate, and EFS"],
    ["ecr-push-event-deploy", "auto-deploy"],
    ["sagemaker-bring-your-own", "SageMaker from scratch"],
    ["dockerfile-to-registry", "beginner"],
  ];
  for (const [slug, part] of pairs) expect(FIGURES.find((f) => f.slug === slug)?.credit).toContain(part);
});

test("every picture has an explanation, shown on its module page", () => {
  for (const f of FIGURES) expect(f.explain?.length ?? 0, f.slug).toBeGreaterThan(150);
  const { container } = open("lifecycle");
  const shown = FIGURES.filter((f) => f.module === "lifecycle");
  expect(container.querySelectorAll(".figs .explain")).toHaveLength(shown.length);
  expect(screen.getByText(shown[0].explain)).toBeInTheDocument();
});
