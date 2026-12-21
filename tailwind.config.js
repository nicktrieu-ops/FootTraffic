/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./App.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        crowd: {
          quiet: "#10B981",
          moderate: "#F59E0B",
          busy: "#F97316",
          packed: "#EF4444",
        },
      },
    },
  },
  plugins: [],
};
