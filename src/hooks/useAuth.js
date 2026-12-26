import { useState, useEffect, createContext, useContext } from "react";
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../firebase";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState("");

  useEffect(() => {
    let unsubProfile;
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      if (unsubProfile) unsubProfile();
      setLoading(true);
      setUser(firebaseUser);
      setProfile(null);
      setProfileError("");
      if (firebaseUser) {
        unsubProfile = onSnapshot(doc(db, "usuarios", firebaseUser.uid), snap => {
          setProfile(snap.exists() ? snap.data() : null);
          setLoading(false);
        }, () => {
          setProfile(null);
          setProfileError("Não foi possível carregar seu perfil. Saia e tente novamente.");
          setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });
    return () => {
      unsub();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  const login = (email, password) => signInWithEmailAndPassword(auth, email, password);
  const logout = () => signOut(auth);

  return (
    <AuthContext.Provider value={{ user, profile, loading, login, logout }}>
      {loading ? <p>Carregando perfil...</p> :
        user && (profileError || !["admin", "professor"].includes(profile?.papel)) ? (
          <div className="login-bg"><div className="login-card">
            <p>{profileError || "Seu usuário não possui um perfil autorizado. Procure um administrador."}</p>
            <button className="btn-login" onClick={logout}>Sair</button>
          </div></div>
        ) : children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
