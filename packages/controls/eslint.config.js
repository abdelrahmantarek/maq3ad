import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules', 'src/*.generated.ts'] },
  ...tseslint.configs.recommended,
);
