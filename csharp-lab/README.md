# Apokolips C# Code Analyzer

A lightweight browser-based educational simulator for uploaded C# console source files.

## How it works
1. Select one UTF-8 `.cs` source file.
2. The browser reads the source and locates `Main()`.
3. A small parser interprets the supported C# statements.
4. The simulator displays the generated console output and analysis notes.

No Python server, Docker daemon, external compiler API, or backend deployment is required. GitHub Pages can host this frontend as a static page.

## Supported C# subset
- Primitive local variables: `int`, `long`, `double`, `float`, `string`, `bool`, and `var`
- Numeric and string expressions, arithmetic, comparisons, and logical operators
- `if / else`, `for`, and `while`
- Increment/decrement and compound assignment
- `Console.Write()` and `Console.WriteLine()`
- `Console.ReadLine()` with input entered in the input box
- Common numeric conversions: `int.Parse`, `long.Parse`, `double.Parse`, `Convert.ToInt32`, `Convert.ToInt64`, `Convert.ToDouble`

## Important limitations
This is **not a full C# compiler** and does not execute arbitrary .NET assemblies. It simulates a deliberately limited subset of C# commonly used in beginner console exercises. It does not currently support arrays, methods other than Main, classes/objects, LINQ, exception handling, switch, do/while, file/network APIs, or the complete C# language. Unsupported constructs are reported rather than silently guessed. It is designed for learning and tracing program logic; verify important results with Visual Studio 2010 or a real compiler.

## Hosting
The `csharp-lab/` directory can be served as a static GitHub Pages path:
`https://www.apokolips.xyz/csharp-lab/`
