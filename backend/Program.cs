var builder = WebApplication.CreateBuilder(args);

// Configure CORS to allow the React frontend to communicate during development
// TODO(security): Restrict CORS origin in production to trusted domains
builder.Services.AddCors(options => {
    options.AddPolicy("AllowAll", policy => {
        policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod();
    });
});

var app = builder.Build();

app.UseCors("AllowAll");

// Define the API endpoint
app.MapGet("/api/budget", () => 
{
    return new[] {
        new { Id = 1, Category = "Groceries", Amount = 150.50 },
        new { Id = 2, Category = "Utilities", Amount = 85.00 }
    };
});

app.Run("http://0.0.0.0:8080");
