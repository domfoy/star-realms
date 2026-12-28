import react from "@vitejs/plugin-react";

export default {
  plugins: [react()],
  test: {
    environmentMatchGlobs: [["test/ui/**", "jsdom"]],
    setupFiles: ["test/ui/setup.ts"],
  },
};
