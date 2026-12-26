/** The build copies the file to `media/`, and the import gives its address (`loader` in `angular.json`). */
declare module '*.mp3' {
  const url: string;
  export default url;
}
