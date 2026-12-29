# Run from the repository root. Render trusted sources in a fresh directory.
example <- normalizePath("examples/litedown")
source(file.path(example, "comments.R"))
if (dir.exists(".reader/R")) {
  .libPaths(c(normalizePath(".reader/R"), .libPaths()))
  Sys.setenv(R_LIBS = paste(.libPaths(), collapse = .Platform$path.sep))
}
stopifnot(packageVersion("litedown") >= "1.0")
work <- tempfile("field-notes-")
dir.create(work)
for (path in c("index.Rmd", "_litedown.yml", "posts")) {
  stopifnot(file.copy(file.path(example, path), work, recursive = TRUE))
}
local({
  previous <- setwd(work)
  on.exit(setwd(previous))
  litedown::fuse_site(".")
})
output <- ".reader/field-notes"
for (page in c("index.html", "posts/low-tide/index.html")) {
  dest <- file.path(output, page)
  dir.create(dirname(dest), recursive = TRUE, showWarnings = FALSE)
  stopifnot(file.copy(file.path(work, page), dest, overwrite = TRUE))
}
add_comments("https://fieldnotes.example/", output = output,
             state = ".reader/field-notes-state", mode = "demo")
message(normalizePath(file.path(output, "index.html")))
