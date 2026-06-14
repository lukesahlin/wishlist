// Provide the in-memory AsyncStorage mock so modules that import it at load
// time (lib/supabase.ts, lib/store.tsx, lib/prefs.tsx) can be required in tests.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
