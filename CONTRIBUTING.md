> [!NOTE]
> Please prefer English language for all communication.

# Contributing to VerseLab

Thank you for considering contributing to VerseLab! Before opening an issue, please check that a similar one hasn't already been reported.

## How to Contribute

1. **Fork** the repository
2. **Clone** your fork: `git clone https://github.com/your-username/VerseLab.git && cd VerseLab`
3. **Create** a feature branch: `git checkout -b feat/my-feature`
4. **Install dependencies:**

   ```bash
   # Backend
   cd backend && uv sync

   # Frontend
   cd frontend && npm install
   ```

5. **Make your changes** and test them locally

6. **Format and lint** your code to ensure it follows the project style:
   ```bash
   # Frontend
   cd frontend && npm run format && npm run lint
   ```

7. **Commit** your changes using the conventional commit format (see below).

8. **Submit a pull request** with a clear description of what you changed and why

## Commit Messages

We follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>[optional scope]: <description>
```

Allowed types:

| Type       | Description                          |
| ---------- | ------------------------------------ |
| `feat`     | New feature                          |
| `fix`      | Bug fix                              |
| `refactor` | Code change (no new feature or fix)  |
| `perf`     | Performance improvement              |
| `docs`     | Documentation only                   |
| `style`    | Formatting, missing semicolons, etc. |
| `test`     | Adding or correcting tests           |
| `ci`       | CI/CD changes                        |
| `chore`    | Repository maintenance               |
| `revert`   | Revert a previous commit             |

## Development

```bash
# Run backend
cd backend && uv run uvicorn app.main:app --reload

# Run frontend
cd frontend && npm run dev

# Run tests
cd backend && uv run pytest
```

## Guidelines

- Keep pull requests focused — one feature or fix per PR
- Add tests for new backend functionality when possible
- Ensure `tsc --noEmit` passes before submitting frontend changes

If you have questions, feel free to open an issue or start a discussion.
