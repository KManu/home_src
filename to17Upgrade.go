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
		"ng update @angular/material@14 --force",
		"ng update @angular/core@15 @angular/cli@15 --force",
		"ng update @angular/material@15 --force",
		"ng update @angular/core@16 @angular/cli@16 --force",
		"ng update @angular/core@17 @angular/cli@17 --force",
		// Add more commands here as needed based on the migration guide
	}

	for _, cmd := range commands {
		fmt.Printf("Executing command: %s\n", cmd)
		if err := executeCommand(cmd); err != nil {
			fmt.Printf("Error while running command: %v :: %v\n", cmd, err)
			// Handle the error as needed (stop execution, retry, etc.)
			break
		}
		gitcmd := exec.Command("git add . && git commit -m 'Persisting changes from  '")
		gitcmd.Stdout = os.Stdout
		gitcmd.Stderr = os.Stderr
		err := gitcmd.Run()
		if err != nil {
			fmt.Printf("Error while running command: %v :: %v\n", gitcmd, err)
			// Handle the error as needed (stop execution, retry, etc.)
			break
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
