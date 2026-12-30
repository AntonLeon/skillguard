# Инструкция публикации SkillGuard на маркетплейсы (органический трафик из поиска)

Все 4 площадки дают **бесплатный поисковый трафик без рекламы**: разработчики сами ищут `mcp security`, `skill.md scanner`, `cursor security`, `claude code audit`.

## 1. GitHub + GitHub Marketplace (GitHub Action)
```bash
cd /Users/anton/Projects/skillguard
git init && git add -A && git commit -m "feat: SkillGuard v1.0.0 CLI, VS Code/Cursor extension & GitHub Action"
gh repo create AntonLeon/skillguard --public --source=. --push
git tag v1.0.0 && git push origin v1.0.0
```
Затем на странице релиза GitHub отметьте галочку **«Publish this Action to the GitHub Marketplace»** (категория *Security* / *Code quality*).

## 2. npm Registry (`npx skillguard-audit`)
```bash
npm login
npm publish --access public
```
После публикации любой пользователь сможет запускать сканер без установки одной командой:
`npx skillguard-audit audit owner/repo`

## 3. Open VSX Registry (поиск внутри Cursor, Windsurf, Antigravity, VSCodium)
1. Создайте бесплатный токен на https://open-vsx.org/ (вход через GitHub).
2. Опубликуйте готовый `.vsix`:
```bash
npx ovsx publish dist/skillguard-auditor-1.0.0.vsix -p <OPEN_VSX_TOKEN>
```

## 4. Visual Studio Code Marketplace
1. Создайте издателя `antonleon` на https://marketplace.visualstudio.com/manage.
2. Загрузите `dist/skillguard-auditor-1.0.0.vsix` прямо через веб-интерфейс (кнопка **New extension → Visual Studio Code**).

## 5. Монетизация (Freemium без рекламы)
- Бесплатная версия (CLI + базовое расширение) привлекает установки из поиска VS Code / Open VSX / npm / GitHub Marketplace.
- В README и описании расширения добавьте ссылку на **SkillGuard Pro / Team** (Gumroad / LemonSqueezy / VK Товары, $19–$29 разово или $9/мес):
  - готовые корпоративные политики (`skillguard.policy.json` пресеты SOC2 / FinTech / Zero-Trust);
  - расширенный набор правил под новые векторы атак;
  - массовый аудит всех репозиториев организации + HTML/PDF-отчёт.
