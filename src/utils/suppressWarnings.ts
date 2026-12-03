import { LogBox } from "react-native";

if (__DEV__) {
  const ignoreWarns = [
    "SafeAreaView has been deprecated",
    "setLayoutAnimationEnabledExperimental is currently a no-op",
  ];

  LogBox.ignoreLogs(ignoreWarns);

  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    const message = args
      .map((arg) => (typeof arg === "string" ? arg : String(arg)))
      .join(" ");
    if (ignoreWarns.some((w) => message.includes(w))) {
      return;
    }
    originalWarn(...args);
  };
}
