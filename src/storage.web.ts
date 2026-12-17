export async function load(k: string) {
  return localStorage.getItem("bm:" + k);
}
export async function save(k: string, v: string) {
  localStorage.setItem("bm:" + k, v);
}
export async function readKey() {
  return null;
}
export async function writeKey(k: string) {
  if (k) throw Error("浏览器预览仅支持临时密钥");
}
export async function share(name: string, data: unknown) {
  const a = document.createElement("a");
  a.download = name + ".json";
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export async function pick() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  return new Promise<any>((resolve, reject) => {
    input.onchange = async () => {
      try {
        resolve(JSON.parse(await input.files![0].text()));
      } catch (e) {
        reject(e);
      }
    };
    input.oncancel = () => resolve(undefined);
    input.click();
  });
}
