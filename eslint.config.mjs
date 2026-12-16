import js from '@eslint/js'
import ts from 'typescript-eslint'
import globals from 'globals'
import hooks from 'eslint-plugin-react-hooks'
import next from '@next/eslint-plugin-next'

export default [
  { ignores: ['.next/**','out/**','dist/**','coverage/**','next-env.d.ts','**/*.min.js'] },
  js.configs.recommended,
  {files:['scripts/**/*.{js,mjs,cjs}','docs/**/browser/*.mjs'],languageOptions:{globals:globals.browser}},
  {
    languageOptions: { globals: globals.node },
    rules: {
      'no-unused-vars': ['warn',{args:'none',caughtErrors:'none'}],
      'no-empty': ['error',{allowEmptyCatch:true}],
      'no-irregular-whitespace': ['error',{skipStrings:true,skipJSXText:true}],
      'preserve-caught-error':'warn',
      'no-useless-assignment':'warn'
    }
  },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { parser: ts.parser },
    plugins: { '@typescript-eslint': ts.plugin, 'react-hooks': hooks, '@next/next': next },
    rules: {
      ...ts.configs.recommended.find(c=>c.name==='typescript-eslint/eslint-recommended')?.rules,
      'no-undef':'off', 'no-unused-vars':'off', 'no-redeclare':'off',
      '@typescript-eslint/no-unused-vars':['warn',{args:'none',caughtErrors:'none',ignoreRestSiblings:true}],
      '@typescript-eslint/no-explicit-any':'warn',
      '@typescript-eslint/no-non-null-asserted-optional-chain':'error',
      'prefer-const':'warn',
      'react-hooks/rules-of-hooks':'error',
      'react-hooks/exhaustive-deps':'warn',
      '@next/next/no-img-element':'warn'
    }
  },
  { files: ['public/**/*.js'], languageOptions: { sourceType:'script', globals: globals.browser } }
]
