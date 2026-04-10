export type Book = {
  id: string;
  title: string;
  author: string;
  topic: string;
  level: "beginner" | "intermediate" | "advanced";
  priceUSD: number;
  summary: string;
};

export const BOOKS: Book[] = [
  { id: "b01", title: "React en Profundidad", author: "Lucía Fernández", topic: "React", level: "intermediate", priceUSD: 29, summary: "De hooks a Server Components con ejemplos reales de producción." },
  { id: "b02", title: "Domando Rust", author: "Marcos Pereyra", topic: "Rust", level: "beginner", priceUSD: 34, summary: "Una introducción humana a ownership, borrowing y lifetimes." },
  { id: "b03", title: "Arquitectura Limpia en Práctica", author: "Sofía Valenzuela", topic: "Arquitectura", level: "advanced", priceUSD: 42, summary: "Cómo aplicar Clean Architecture sin caer en over-engineering." },
  { id: "b04", title: "Diseñando Sistemas Distribuidos", author: "Ignacio Ruiz", topic: "Systems Design", level: "advanced", priceUSD: 48, summary: "Patrones reales para escalar servicios más allá del monolito." },
  { id: "b05", title: "TypeScript Sin Vueltas", author: "Camila Ortega", topic: "TypeScript", level: "beginner", priceUSD: 25, summary: "El lenguaje explicado desde los tipos básicos hasta genéricos avanzados." },
  { id: "b06", title: "Go para Impacientes", author: "Diego Castro", topic: "Go", level: "beginner", priceUSD: 27, summary: "Aprendé Go construyendo una API real desde el primer capítulo." },
  { id: "b07", title: "PostgreSQL: El Libro Gordo", author: "Valentina Ríos", topic: "Databases", level: "intermediate", priceUSD: 39, summary: "Índices, queries complejas y tuning que los docs oficiales no explican." },
  { id: "b08", title: "Kubernetes Sin Dolor", author: "Andrés Molina", topic: "DevOps", level: "intermediate", priceUSD: 36, summary: "Deploy, scaling y troubleshooting sin perder la cordura." },
  { id: "b09", title: "Machine Learning para Programadores", author: "Paula Benítez", topic: "Machine Learning", level: "beginner", priceUSD: 32, summary: "De regresión lineal a redes neuronales, con código Python sin magia." },
  { id: "b10", title: "El Arte del Refactoring", author: "Javier Soto", topic: "Clean Code", level: "intermediate", priceUSD: 31, summary: "Cómo mejorar código legado sin romperlo, con ejemplos paso a paso." },
];
