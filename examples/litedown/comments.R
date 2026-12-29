# Source this file from the checkout so the Node adapter can find its dependencies.
add_comments <- local({
  files <- unlist(lapply(sys.frames(), function(frame) frame$ofile))
  adapter <- file.path(dirname(normalizePath(tail(files, 1))), "integrate.mjs")
  stopifnot(file.exists(adapter))
  function(site, posts = "posts", output = "_site", state = ".reader/litedown",
           moderation = NULL, collection = NULL, mode = c("live", "demo", "replica")) {
    mode <- match.arg(mode)
    args <- c(adapter, "--site", site, "--posts", posts, "--output", output,
              "--state", state, "--mode", mode)
    if (!is.null(moderation)) args <- c(args, "--moderation", moderation)
    if (!is.null(collection)) args <- c(args, "--collection", collection)
    status <- system2("node", shQuote(args))
    if (status != 0L) stop("Comment build failed. Do not publish this staging directory.")
    invisible(output)
  }
})
