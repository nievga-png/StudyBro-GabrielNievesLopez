# StudyBro-GabrielNievesLopez

StudyBro is a study task organizer that helps students keep track of their upcoming work, or anyone with a tight schedule. It is mostly aimed at students but it can work for any sort of task organizing. StudyBro also has an AI feature that summarizes study notes and recommends what to focus on. 

Users can make an account, log into the account, add tasks, and attach notes.

The API used:
Google Gemini API. 
It was used for the summary feature. It lists the important topics, and suggests what should be focused on. The notes are sent to Gemini, which returns the overview. The server checks the response before sending the summary back. 

Running the Server:
- Clone or download the repository from GitHub
- Open the project's folder in a terminal
- Install the packages by running "npm install"
- Create the .env file and add the Gemini API key and session secret.
- Start the server by running "npm start"
- Open in your browser with "http://localhost:3000"

Feature list:
- Log in
- Sign up
- Study page only accessible after logged in
- Task notes, saving tasks, deleting tasks and editing tasks
- Crossing off completed tasks
- AI study note summarizing and recommendations.
- AI key topics
- Test account

Database Schema:
A SQLite database is used called studybro.db. It is used for user accounts and to store the user's tasks. There are two tables included, the users table and tasks table.

Users Table:
- id - identification for each user which increases with each new user.
- username - the username of the user. (This must be filled in and there can be no duplicates)
- email - the users email address. (This must be filled in and there can be no duplicates)
- password - keeps a stored hashed password for security.

This table stores the information for each account. 

Tasks Table: (To make sure tasks are attached to the correct account, every task is linked to a user with the user_id column. )

- id - unique identification for each task which increases with each task.
- user_id - identification for each user.
- title - the title of the task. (This must be filled in)
- notes - the notes for the task. Can be left empty.
- completed - 0 (unfinished) 1 (finished.) Keeps track of completion status for the task.

This table stores the tasks created by the users. 


Test Account:
- Username: test
- Password: test
- Email: test@example.com
