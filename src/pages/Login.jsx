import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth, db } from "../firebase";

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setErro(""); setCarregando(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, senha);
      const snap = await getDoc(doc(db, "usuarios", cred.user.uid));
      if (!snap.exists()) { navigate("/admin"); return; }
      const perfil = snap.data();
      navigate(perfil.papel === "admin" ? "/admin" : "/professor");
    } catch (err) {
      setErro("E-mail ou senha incorretos. Verifique seus dados.");
    } finally { setCarregando(false); }
  }

  return (
    <div className="login-bg">
      <div className="login-card">
        <div className="login-icon">🚻</div>
        <h1 className="login-title">Controle de banheiro</h1>
        <p className="login-sub">Sistema escolar em tempo real</p>
        <form onSubmit={handleSubmit} className="login-form">
          <label className="field-label">E-mail institucional</label>
          <input type="email" className="field-input" placeholder="professor@escola.edu.br"
            value={email} onChange={e => setEmail(e.target.value)} required />
          <label className="field-label">Senha</label>
          <input type="password" className="field-input" placeholder="••••••••"
            value={senha} onChange={e => setSenha(e.target.value)} required />
          {erro && <p className="erro-msg">{erro}</p>}
          <button type="submit" className="btn-login" disabled={carregando}>
            {carregando ? "Entrando…" : "Entrar"}
          </button>
        </form>
        <p className="login-rodape">Autenticado via Firebase Auth · Dados criptografados</p>
      </div>
    </div>
  );
}
