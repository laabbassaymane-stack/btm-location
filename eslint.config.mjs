import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'

export default tseslint.config(
 {ignores:['node_modules/**','.next/**','output/**','tmp/**','lib/**','app/api/**','tests/**']},
 ...tseslint.configs.recommended,
 {files:['**/*.tsx','**/*.ts'],plugins:{'react-hooks':reactHooks},rules:{
  'react-hooks/rules-of-hooks':'error',
  '@typescript-eslint/no-unused-vars':['warn',{argsIgnorePattern:'^_',varsIgnorePattern:'^_'}],
  '@typescript-eslint/no-explicit-any':'warn',
 }},
)
