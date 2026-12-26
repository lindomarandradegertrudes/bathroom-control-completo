import { act } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";

let mockAuth;

jest.mock("./hooks/useAuth", () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => mockAuth,
}));

jest.mock("./firebase", () => ({ db: {} }));
jest.mock("firebase/functions", () => ({
  getFunctions: jest.fn(),
  httpsCallable: jest.fn(),
}));
jest.mock("firebase/firestore", () => ({
  collection: jest.fn(),
  doc: jest.fn(),
  onSnapshot: jest.fn(() => () => {}),
  orderBy: jest.fn(),
  query: jest.fn(),
  setDoc: jest.fn(),
  where: jest.fn(),
  writeBatch: jest.fn(),
}));
jest.mock("./hooks/useBanheiro", () => ({
  useBanheiro: () => ({ alunos: [], saidas: [], loading: false, registrarSaida: jest.fn() }),
  useContadoresDia: () => [],
}));

let container;
let root;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function renderizar(papel, caminho) {
  mockAuth = { user: { uid: "usuario" }, profile: { nome: "Usuário", papel }, logout: jest.fn() };
  window.history.pushState({}, "", caminho);
  act(() => root.render(<App />));
}

function clicar(texto) {
  const link = [...container.querySelectorAll("a")].find(elemento => elemento.textContent === texto);
  expect(link).toBeDefined();
  act(() => link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
}

test("administrador entra na tela de professor e pode ir e voltar da administração", () => {
  renderizar("admin", "/");
  expect(window.location.pathname).toBe("/professor");
  clicar("Administração");
  expect(window.location.pathname).toBe("/admin");
  clicar("Minha turma");
  expect(window.location.pathname).toBe("/professor");
});

test("professor não vê o acesso administrativo e não entra pela URL", () => {
  renderizar("professor", "/admin");
  expect(window.location.pathname).toBe("/professor");
  expect([...container.querySelectorAll("a")].some(link => link.textContent === "Administração")).toBe(false);
});
