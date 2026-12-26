import { useState, useEffect } from "react";
import { collection, onSnapshot, addDoc, serverTimestamp, query, where, orderBy, Timestamp, getDoc, setDoc, doc } from "firebase/firestore";
import { db } from "../firebase";

function hojeKey() { return new Date().toISOString().slice(0, 10); }
function horaAtual() {
  const now = new Date();
  return now.getHours().toString().padStart(2,"0") + ":" + now.getMinutes().toString().padStart(2,"0");
}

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

  async function registrarSaida(aluno, professorNome) {
    const diaKey = hojeKey();
    const hora = horaAtual();
    const contRef = doc(db, "contadores", `${aluno.id}_${diaKey}`);
    const contSnap = await getDoc(contRef);
    const atual = contSnap.exists() ? contSnap.data().total : 0;

    await setDoc(contRef, {
      alunoId: aluno.id, nomeAluno: aluno.nome, turma: aluno.turma,
      diaKey, total: atual + 1, ultimaHora: hora, isencaoMedica: aluno.isencaoMedica || false,
    }, { merge: true });

    await addDoc(collection(db,"saidas"), {
      alunoId: aluno.id, nomeAluno: aluno.nome, turma: aluno.turma,
      numero: aluno.numero, isencaoMedica: aluno.isencaoMedica || false,
      professor: professorNome, diaKey, hora, criadoEm: serverTimestamp(),
    });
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
