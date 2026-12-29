"""Rebuild a trusted local blog commit into an isolated, ignored preview."""
import datetime
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[2]
os.chdir(root)
repo = Path(sys.argv[1] if len(sys.argv) > 1 else '.reader/upstream').resolve()
cache = root / '.reader'
cache.mkdir(exist_ok=True)
today = datetime.datetime.now(datetime.timezone.utc).date()
env = dict(os.environ, LC_ALL='C.utf8', TZ='UTC')
libs = Path.home() / 'R/x86_64-pc-linux-gnu-library'
if 'R_LIBS_USER' not in env and (libs / '4.3').is_dir():
    env['R_LIBS_USER'] = f'{libs}/4.6:{libs}/4.3'
env['R_LIBS'] = os.pathsep.join(filter(None, [str(cache / 'R'), env.get('R_LIBS')]))
ref = 'HEAD' if len(sys.argv) > 1 else 'refs/remotes/origin/main'

def run(*args, cwd=root):
    subprocess.run(args, cwd=cwd, env=env, check=True)

def fixture(base, name, title, date):
    target = base / 'posts' / name
    target.mkdir()
    (target / 'index.Rmd').write_text(f"""---
title: "{title}"
theme: "Local preview"
date: {date}
---

This page exists only in the local preview. The discussion below uses the original test URL.
""")

with tempfile.TemporaryDirectory(dir=cache) as tmp:
    work = Path(tmp)
    src = work / 'source'
    src.mkdir()
    archive = work / 'blog.tar'
    commit = subprocess.check_output(['git', '-C', repo, 'rev-parse', ref], text=True).strip()
    print('Blog commit', commit, flush=True)
    run('Rscript', '--vanilla', '-e', 'stopifnot(packageVersion("litedown") >= "1.0")')
    run('git', '-C', repo, 'archive', '-o', archive, commit, 'build.R', '_litedown.yml',
        'about.Rmd', 'tools.Rmd', 'index.Rmd', 'assets', 'R', 'posts')
    run('tar', '-xf', archive, '-C', src)
    fixture(src, 'comment-test', 'Comment test', today)
    fixture(src, '2999-01-01-preview-hold', 'Unreleased preview sentinel', '2999-01-01')
    run('Rscript', '--vanilla', 'build.R', cwd=src)
    site = work / 'site'

    def stage(path):
        dest = site / path
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src / path, dest)

    for page in ['index.html', 'about.html', 'tools.html', 'posts/index.html', 'assets/style.css']:
        stage(page)
    for tag in (src / 'tags').glob('*.html'):
        stage(tag.relative_to(src))
    for post in (src / 'posts').iterdir():
        if not post.is_dir():
            continue
        if post.name != 'comment-test':
            if not re.fullmatch(r'\d{4}-\d\d-\d\d-[\w-]+', post.name, re.ASCII):
                continue
            if datetime.date.fromisoformat(post.name[:10]) > today:
                continue
        stage(post.relative_to(src) / 'index.html')
        for image in (post / 'index__files').glob('*.png'):
            stage(image.relative_to(src))
    for page in site.rglob('*.html'):
        if '2999-01-01-preview-hold' in page.read_text():
            raise ValueError('Unreleased post in preview')
    # Keep blog-specific typography separate from the reusable stylesheet.
    with (site / 'assets/style.css').open('a') as style:
        style.write('\n@media (max-width: 480px) { main { overflow-wrap: anywhere; } }\n')
    run('Rscript', '--vanilla', '-e',
        'source("examples/litedown/comments.R"); '
        'add_comments("https://cathalbyrnegit.github.io/", output=commandArgs(TRUE)[1], '
        'state=".reader", mode="replica")', site)
    target = cache / 'site'
    if target.exists():
        target.rename(work / 'previous')
    site.rename(target)
    print('Local discussion:', (target / 'posts/comment-test/index.html').as_uri())
