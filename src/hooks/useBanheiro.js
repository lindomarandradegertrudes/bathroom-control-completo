import { useState, useEffect } from "react";
import { collection, onSnapshot, query, where, orderBy, Timestamp } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { db } from "../firebase";

function hojeKey() { return new Date().toISOString().slice(0, 10); }

export function useBanheiro(turmaSelecionada) {
  const [alunos, setAlunos] = useState([]);
  const [saidas, setSaidas] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!turmaSelecionada) return;
    const q = query(collection(db,"alunos"), where("turma","==",turmaSelecionada), orderBy("numero"));
    const unsub = onSnapshot(q, (snap) => {
      setAlunos(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
    return unsub;
  }, [turmaSelecionada]);

  useEffect(() => {
    const inicioDia = Timestamp.fromDate(new Date(new Date().setHours(0,0,0,0)));
    const q = query(collection(db,"saidas"), where("criadoEm",">=",inicioDia), orderBy("criadoEm","desc"));
    const unsub = onSnapshot(q, (snap) => {
      setSaidas(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return unsub;
  }, []);

  async function registrarSaida(aluno) {
    const registrar = httpsCallable(getFunctions(undefined, "southamerica-east1"), "registrarSaida");
    await registrar({ alunoId: aluno.id });
  }

  return { alunos, saidas, loading, registrarSaida };
}

export function useContadoresDia() {
  const [contadores, setContadores] = useState([]);
  useEffect(() => {
    const diaKey = hojeKey();
    const q = query(collection(db,"contadores"), where("diaKey","==",diaKey));
    const unsub = onSnapshot(q, (snap) => {
      setContadores(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return unsub;
  }, []);
  return contadores;
}
