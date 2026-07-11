# Guitar Practice

ギター練習用のWebアプリです。ドラムとベースの簡易バッキングを流しながら、短いギターフレーズのタブ譜を見て練習できます。

公開URL:

https://ogurasousui.github.io/guitar-practice-app/

## 現在できること

- 強弱と2小節バリエーションを持つドラム／ベースのバッキング再生
- 再生と停止
- BPM変更
- 1から2小節のタブ譜表示
- 練習したいフレーズの選択
- PC幅とスマホ幅のレスポンシブ表示

## 技術構成

- Vite
- React
- TypeScript
- Web Audio API
- GitHub Pages

## 開発コマンド

依存関係のインストール:

```sh
npm ci
```

ローカル起動:

```sh
npm run dev
```

ビルド確認:

```sh
npm run build
```

単体テスト:

```sh
npm test
```

UI確認:

```sh
npm run test:e2e
```

## 開発フロー

`main` は公開用ブランチです。開発は作業ブランチで行い、PR経由で `main` にマージします。

詳細な開発ルールとCodexレビュー方針は [AGENTS.md](./AGENTS.md) を参照してください。

## GitHub Pages

`main` にマージされると、GitHub Actionsでビルドされ、GitHub Pagesへデプロイされます。

## Audio credits

ドラム音源には、enoeによるPearl Master Studio Pack 1を使用しています。Creative Commons Attribution 3.0ライセンスで配布されています。詳細は [public/audio/drums/LICENSE.md](./public/audio/drums/LICENSE.md) を参照してください。
