import Storage from "expo-sqlite/kv-store";
import * as Secure from "expo-secure-store";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as Picker from "expo-document-picker";
export const load = (key: string) => Storage.getItemAsync(key);
let chain = Promise.resolve();
export function save(key: string, value: string) {
  const task = chain.then(() => Storage.setItemAsync(key, value));
  chain = task.catch(() => {});
  return task;
}
export const readKey = () => Secure.getItemAsync("bmonitor.deepseek");
export const writeKey = (key: string) =>
  key
    ? Secure.setItemAsync("bmonitor.deepseek", key, {
        keychainAccessible: Secure.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      })
    : Secure.deleteItemAsync("bmonitor.deepseek");
export async function share(name: string, data: unknown) {
  const file = new File(Paths.cache, name + ".json");
  file.create({ overwrite: true });
  file.write(JSON.stringify(data, null, 2));
  try {
    await Sharing.shareAsync(file.uri, {
      mimeType: "application/json",
      UTI: "public.json",
    });
  } finally {
    if (file.exists) file.delete();
  }
}
export async function pick() {
  const result = await Picker.getDocumentAsync({
    type: ["application/json", "public.json", "text/plain"],
    copyToCacheDirectory: true,
  });
  if (result.canceled) return;
  const f = new File(result.assets[0].uri);
  if (f.size > 12e6) throw Error("文件超过 12 MB");
  return JSON.parse(await f.text());
}
