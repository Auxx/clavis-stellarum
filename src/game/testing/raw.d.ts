/** Vite gives the text of a file that is imported with `?raw`. Only specs use it. */
declare module '*.md?raw' {
  const text: string;
  export default text;
}
