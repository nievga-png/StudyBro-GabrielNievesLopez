
// get the signup and login sections
// get the links for switching between sections
// get the signup and login forms
const signupSection = document.querySelector("#signupSection");
const loginSection = document.querySelector("#loginSection");
const showLogin = document.querySelector("#showLogin");
const showSignup = document.querySelector("#showSignup");
const signupForm = document.querySelector("#signupForm");
const loginForm = document.querySelector("#loginForm");


// show the login section
showLogin.addEventListener("click", function(event)
{
    event.preventDefault();

    signupSection.classList.add("hidden");
    loginSection.classList.remove("hidden");
});

// show the signup section
showSignup.addEventListener("click", function(event)
{
    event.preventDefault();

    loginSection.classList.add("hidden");
    signupSection.classList.remove("hidden");
});

// handle signup form submission
signupForm.addEventListener("submit", function(event)
{
    event.preventDefault();

    signupUser();
});
// handle login form submission
loginForm.addEventListener("submit", function(event)
{
    event.preventDefault();

    loginUser();
});


// create a new user account
async function signupUser()
{
    const username = document.querySelector("#signupUsername").value;
    const email = document.querySelector("#signupEmail").value;
    const password = document.querySelector("#signupPassword").value;

    const response = await fetch("/signup",
    {
        method: "POST",
        headers:
        {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(
        {
            username: username,
            email: email,
            password: password
        })
    });

    const result = await response.json();

    if (response.ok)
    {
        window.location.href = "/home.html";
    }
    else
    {
        alert(result.message);
    }
}

// log in to an existing account
async function loginUser()
{
    const email = document.querySelector("#loginEmail").value;
    const password = document.querySelector("#loginPassword").value;

    const response = await fetch("/login",
    {
        method: "POST",
        headers:
        {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(
        {
            email: email,
            password: password
        })
    });

    const result = await response.json();

    if (response.ok)
    {
        window.location.href = "/home.html";
    }
    else
    {
        alert(result.message);
    }
}