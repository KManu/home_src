package main

import (
	"fmt"
	"os"
	"os/exec"
	"strings"
)

func main() {
	// Define the bash commands needed for updating Angular from v13 to v17
	commands := []string{
		"ng update @angular/core@14 @angular/cli@14 --force",
		"ng update @angular/material@12 --force",
		"ng update @angular/material@13 --force",
		"ng update @angular/material@14 --force",
		"ng update @angular/core@15 @angular/cli@15 --force",
		"ng update @angular/material@15 --force",
		"ng update @angular/core@16 @angular/cli@16 --force",
		"ng update @angular/core@17 @angular/cli@17 --force",
		// Add more commands here as needed based on the migration guide
	}

	gitCommands := []string{
		"git add .",
		"git commit -m 'Persisting upgrade changes'",
	}

	for _, cmd := range commands {
		fmt.Printf("** Executing command: %s\n", cmd)
		if err := executeCommand(cmd); err != nil {
			fmt.Printf("Error while running command: %v :: %v\n", cmd, err)
			// Handle the error as needed (stop execution, retry, etc.)
			break
		}

		for _, gitCmd := range gitCommands {
			fmt.Printf("** Executing git command: %s\n", gitCmd)
			if err := executeCommand(gitCmd); err != nil {
				fmt.Printf("Error while running command: %v :: %v\n", gitCmd, err)
				// Handle the error as needed (stop execution, retry, etc.)
				break
			}
		}
	}
}

// executeCommand executes a shell command and returns an error if any
func executeCommand(command string) error {
	parts := strings.Fields(command)
	cmd := exec.Command(parts[0], parts[1:]...)
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	return cmd.Run()
}
